import { z } from "zod";
import { ServiceError, conflict, notFound } from "../errors.js";
import { db } from "../db.js";
import { menuInput, searchInput } from "../catalogue-schemas.js";
import { editInput, orderInput, empty } from "../commerce-schemas.js";
import { begin, details, finish, list, newChat } from "./store.js";
import { executeTurn, isApproval } from "./turn.js";
import { gemini } from "./gemini.js";
import { connectTools } from "./dispatch.js";

const reply = z.strictObject({
  id: z.uuid(),
  stage: z.enum(["REVIEW", "HIGH_VALUE"]),
});
const action = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("edit"), edit: editInput }),
  z.strictObject({ type: z.literal("browse"), query: searchInput }),
  z.strictObject({ type: z.literal("menu"), query: menuInput }),
  z.strictObject({ type: z.literal("cancel"), ...orderInput.shape }),
  ...["preview", "approve", "usual", "moment"].map((type) =>
    z.strictObject({ type: z.literal(type) }),
  ),
]);
const inputSchema = z
  .strictObject({
    client_message_id: z.uuid(),
    generation_limit: z.int().min(0).max(6).optional(),
    text: z.string().trim().min(1).max(2000).optional(),
    action: action.optional(),
    reply_to: reply.optional(),
  })
  .refine((v) => Boolean(v.text) !== Boolean(v.action))
  .refine((v) =>
    v.action?.type === "approve"
      ? !!v.reply_to
      : !v.reply_to || isApproval(v.text ?? ""),
  );

function label({ action, text }) {
  if (text) return text;
  switch (action.type) {
    case "browse":
      return (
        action.query.cuisine ?? action.query.dish_name ?? "Browse restaurants"
      );
    case "menu":
      return "See menu · " + action.query.restaurant_id;
    case "edit":
      return (
        {
          clear: "Clear cart",
          remove: "Remove dish",
          set: "Change quantity",
          constraints: "Update limits",
          swap: "Swap dish",
        }[action.edit.operation] ?? "Add to cart · " + action.edit.dish_id
      );
    case "moment":
      return "Suggestions for now";
    case "usual":
      return "My usual";
    case "preview":
      return "Review my order";
    case "approve":
      return "Approve this review";
    case "cancel":
      return "Cancel order";
  }
}

export function agentRoutes(app, settings, options) {
  const model = options.model === undefined ? gemini(settings) : options.model;
  app.get("/api/conversations", async (req, res) =>
    res.json(await list(req.user.id, !!model)),
  );
  app.post("/api/conversations", async (req, res) => {
    if (!empty.safeParse(req.body ?? {}).success)
      throw new ServiceError(400, "Expected an empty request.");
    res.status(201).json(await newChat(req.user.id));
  });
  app.param("chatId", (req, _res, next) => {
    if (!z.uuid().safeParse(req.params.chatId).success)
      throw new ServiceError(400, "Invalid conversation ID");
    next();
  });
  app.get("/api/conversations/:chatId", async (req, res) =>
    res.json(await details(req.user.id, req.params.chatId)),
  );
  // Explicit UI-only action to remove a temporary restriction from one conversation.
  // Never exposed to the model or MCP; saved profile restrictions always apply.
  const removeConvRestriction = z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("allergen"), value: z.string().min(1).max(32) }),
    z.strictObject({ kind: z.literal("diet"), value: z.enum(["jain", "veg", "eggetarian", "nonveg"]) }),
  ]);
  app.post("/api/conversations/:chatId/restrictions/remove", async (req, res) => {
    const parsed = removeConvRestriction.safeParse(req.body);
    if (!parsed.success)
      throw new ServiceError(400, "Supply a valid restriction to remove.");
    const { kind, value } = parsed.data;
    if (kind === "allergen" && req.user.profile.allergens.includes(value))
      conflict(
        "PROFILE_RESTRICTION",
        "Saved profile allergens always apply. Update them in Profile.",
      );
    if (kind === "diet" && req.user.profile.diet === value)
      conflict(
        "PROFILE_RESTRICTION",
        "Saved profile diet always applies. Update it in Profile.",
      );
    const updated = await db.$transaction(async (tx) => {
      const chat = await tx.conversation.findFirst({
        where: { id: req.params.chatId, user_id: req.user.id },
      });
      if (!chat) notFound();
      const limits = { ...(chat.state?.limits ?? {}) };
      if (kind === "allergen") {
        const rest = (limits.allergens ?? []).filter((a) => a !== value);
        if (rest.length) limits.allergens = rest;
        else delete limits.allergens;
      } else if (limits.diet === value) {
        delete limits.diet;
      }
      const nextState = { ...(chat.state ?? {}), limits };
      if (!Object.keys(limits).length) delete nextState.limits;
      return tx.conversation.update({
        where: { id: chat.id },
        data: { state: nextState },
        select: { id: true, state: true },
      });
    });
    res.json(updated);
  });
  app.post("/api/conversations/:chatId/turns", async (req, res) => {
    const parsed = inputSchema.safeParse(req.body);
    if (!parsed.success)
      throw new ServiceError(
        400,
        "Send one new message or action with its client message ID.",
      );
    const input = parsed.data;
    const { run, chat, pending, duplicate } = await begin(
      req.user.id,
      req.params.chatId,
      input,
      label(input),
      input.text ? model?.name : undefined,
    );
    res.set({
      "Content-Type": "application/x-ndjson",
      "X-Accel-Buffering": "no",
    });
    const emit = (event, data = {}) => {
      if (!res.destroyed && !res.writableEnded)
        res.write(JSON.stringify({ event, data }) + "\n");
    };
    if (duplicate) {
      emit("duplicate", { run_id: duplicate });
      return res.end();
    }
    emit("accepted", { run_id: run.id });
    const ctx = {
      run,
      pending,
      emit,
      count: 0,
      generationLimit: input.generation_limit ?? 6,
      metrics: { requested: model?.name, attempts: 0, usage: [] },
      model,
      profile: req.user.profile,
      state: chat.state,
      signal: AbortSignal.timeout(55000),
    };
    const metrics =
      req.user.profile.is_demo && input.generation_limit !== undefined
        ? ctx.metrics
        : undefined;
    try {
      if (!model && input.text && !input.reply_to)
        throw new ServiceError(
          503,
          "Configure Gemini to chat. Manual browsing and ordering are available.",
          "AI_CONFIG_REQUIRED",
        );
      await connectTools(ctx, settings.INTERNAL_MCP_URL, req.bearer);
      const answer = await executeTurn(ctx, input);
      await finish(ctx, answer);
      emit("turn_completed", { text: answer, metrics });
    } catch (error) {
      const known = error instanceof ServiceError;
      const code = ctx.signal.aborted
        ? "TURN_TIMEOUT"
        : known
          ? error.code
          : "AGENT_FAILURE";
      const message = known
        ? error.message
        : "Turn interrupted. Check cart and orders before retrying.";
      await finish(ctx, message, code);
      emit("turn_failed", { code, message, metrics });
    } finally {
      res.end();
      await ctx.close?.().catch(() => {});
    }
  });
}
