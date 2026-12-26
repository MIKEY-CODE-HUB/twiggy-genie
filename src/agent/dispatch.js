import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import Ajv from "ajv/dist/2020.js";
import formats from "ajv-formats";
import { db } from "../db.js";
import { ServiceError } from "../errors.js";
import { publicTool } from "./store.js";
import { matchesExcludedTerm } from "./safety-extract.js";

const validate = formats(new Ajv({ strict: false, addUsedSchema: false }));
const allowed = new Set([
  "search_restaurants",
  "get_menu",
  "view_cart",
  "add_to_cart",
  "preview_order",
  "place_order",
  "track_order",
  "cancel_order",
]);
const privateTools = new Set(["place_order", "cancel_order"]);
const mutations = new Set([
  "add_to_cart",
  "place_order",
  "cancel_order",
  "preview_order",
]);

function schemaForGemini(value) {
  if (Array.isArray(value)) return value.map(schemaForGemini);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([key]) => !["$schema", "additionalProperties", "format"].includes(key),
      )
      .map(([key, child]) => [key, schemaForGemini(child)]),
  );
}

function safeAddress(address) {
  const url = new URL(address);
  if (
    url.pathname !== "/mcp" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
  )
    throw new ServiceError(
      503,
      "Check internal MCP configuration.",
      "MCP_CONFIG",
    );
  return url;
}

function limit(ctx) {
  if (ctx.signal.aborted || Date.now() > ctx.run.deadline.getTime() - 5000)
    throw new ServiceError(
      504,
      "Turn timed out. Check the cart before trying again.",
      "TURN_TIMEOUT",
    );
  if (ctx.count >= 14)
    throw new ServiceError(
      429,
      "Tool limit reached. Please narrow your request.",
      "TOOL_LIMIT",
    );
}

export async function connectTools(ctx, address, bearer) {
  const client = new Client({ name: "twiggy-agent", version: "3.0.0" });
  ctx.close = () => client.close();
  const transport = new StreamableHTTPClientTransport(safeAddress(address), {
    requestInit: { headers: { Authorization: bearer }, redirect: "error" },
    fetch: (url, init) =>
      fetch(url, {
        ...init,
        redirect: "error",
        signal: AbortSignal.any([
          ctx.signal,
          AbortSignal.timeout(12000),
          ...(init.signal ? [init.signal] : []),
        ]),
      }),
  });
  await client.connect(transport);
  const { tools } = await client.listTools();
  ctx.tools = new Map();
  for (const tool of tools) {
    if (!allowed.has(tool.name) || !tool.outputSchema) continue;
    const { ...input } = tool.inputSchema;
    delete input.$schema;
    const { ...output } = tool.outputSchema;
    delete output.$schema;
    const parametersJsonSchema = schemaForGemini(input);
    // Only the server can attach the revision from a user-directed spice edit.
    if (tool.name === "add_to_cart")
      delete parametersJsonSchema.properties.replace_spice_at_revision;
    ctx.tools.set(tool.name, {
      input: validate.compile(input),
      output: validate.compile(output),
      declaration: {
        name: tool.name,
        description: tool.description,
        parametersJsonSchema,
      },
    });
  }
  if (ctx.tools.size !== allowed.size)
    throw new ServiceError(503, "Incomplete MCP discovery.", "MCP_CONFIG");
  ctx.declarations = [...ctx.tools.values()]
    .map((t) => t.declaration)
    .filter((t) => !privateTools.has(t.name));
  ctx.client = client;
}

// No authority is accepted from model arguments. Only the approval module can
// supply a claimed PendingAction. Destructive edits require a direct UI action.
export async function dispatch(ctx, name, args = {}, options = {}) {
  limit(ctx);
  const schema = ctx.tools.get(name);
  const valid = !!schema?.input(args);
  const { run } = ctx;
  let denied = !valid ? "INVALID_TOOL_INPUT" : null;
  if (
    name === "place_order" &&
    (!options.claim ||
      options.claim.stage !== "CLAIMED" ||
      options.claim.confirmation_id !== args.confirmation_id ||
      options.claim.user_id !== run.user_id ||
      options.claim.conversation_id !== run.conversation_id)
  )
    denied = "APPROVAL_REQUIRED";
  if (
    (name === "cancel_order" ||
      (name === "add_to_cart" && args?.operation === "clear")) &&
    !options.explicit
  )
    denied = "EXPLICIT_ACTION_REQUIRED";
  if (options.model && valid && name === "add_to_cart") {
    const target = ctx.state.spice_edit?.dish_id;
    const replacement = ctx.state.options?.find(
      (d) => d.dish_id === args.replacement_dish_id,
    );
    // A request for milder options is not a choice of a particular substitute.
    if (
      target &&
      (args.operation !== "swap" ||
        args.dish_id !== target ||
        !replacement ||
        !(
          ctx.userText.includes(replacement.dish_id.toLowerCase()) ||
          ctx.userText.includes(replacement.name.toLowerCase())
        ))
    )
      denied = "CHOOSE_REPLACEMENT";
    if (
      options.forgedSpiceEdit ||
      args.operation === "constraints" ||
      (args.replace_spice_at_revision !== undefined &&
        (args.replace_spice_at_revision !== ctx.state.spice_edit?.revision ||
          (args.operation === "swap" &&
            (args.dish_id !== ctx.state.spice_edit?.dish_id ||
              !ctx.state.options?.some(
                (o) => o.dish_id === args.replacement_dish_id,
              ))))) ||
      (args.operation === "remove" && !ctx.removing) ||
      (args.operation === "swap" && !ctx.swapping)
    )
      denied = "EXPLICIT_ACTION_REQUIRED";
    if (
      !denied &&
      (!ctx.referenced.has(args.dish_id) ||
        (args.replacement_dish_id &&
          !ctx.referenced.has(args.replacement_dish_id)))
    )
      denied = "UNKNOWN_DISH_REFERENCE";
    if (!denied && ctx.readOnly) denied = "EXPLICIT_ACTION_REQUIRED";
    if (ctx.changed?.has(args.dish_id)) denied = "DUPLICATE_MUTATION";
  }
  if (
    !denied &&
    valid &&
    name === "add_to_cart" &&
    ["add", "set", "swap"].includes(args.operation ?? "add") &&
    ctx.state.excluded_terms?.length
  ) {
    const targetId = args.replacement_dish_id ?? args.dish_id;
    if (targetId) {
      const dish = await db.dish.findUnique({
        where: { id: targetId },
        select: { name: true },
      });
      if (dish && matchesExcludedTerm(dish.name, ctx.state.excluded_terms))
        denied = "EXCLUDED_DISH_TERM";
    }
  }
  if (name === "preview_order" && ctx.state.spice_edit?.dish_id)
    denied = "CHOOSE_REPLACEMENT";
  if (options.model && ctx.failed && mutations.has(name))
    denied = "PRIOR_ACTION_FAILED";
  if (ctx.unknown && mutations.has(name)) denied = "OUTCOME_UNKNOWN";
  if (
    options.model &&
    ctx.lastMutation &&
    mutations.has(name) &&
    name === ctx.lastMutation.name &&
    JSON.stringify(args) === JSON.stringify(ctx.lastMutation.args)
  )
    denied = "DUPLICATE_MUTATION";
  const record = await db.toolInvocation.create({
    data: {
      run_id: run.id,
      user_id: run.user_id,
      sequence: ++ctx.count,
      call_id: options.callId,
      name: allowed.has(name) ? name : "unknown",
      arguments: valid ? args : {},
      status: denied ? "DENIED" : "STARTED",
    },
  });
  const start = Date.now();
  if (!denied) ctx.emit("tool_started", publicTool(record));
  let status = denied ? "DENIED" : "SUCCEEDED",
    code = denied,
    result;
  if (!denied) {
    if (mutations.has(name)) ctx.lastMutation = { name, args };
    try {
      const response = await ctx.client.callTool(
        { name, arguments: args },
        undefined,
        { timeout: 12000, signal: ctx.signal },
      );
      if (response.isError) {
        code = response._meta?.code ?? "MCP_REJECTED";
        status = "FAILED";
      } else {
        if (!schema.output(response.structuredContent))
          throw new Error("Invalid MCP result");
        result = response.structuredContent;
        // A valid menu response may still be for the wrong named venue or
        // cuisine. Never present it to the model or renderer as a match.
        if (
          options.model &&
          name === "get_menu" &&
          ((ctx.venue &&
            ctx.venue.toLowerCase() !== result.restaurant.name.toLowerCase()) ||
            (ctx.cuisine && ctx.cuisine !== result.restaurant.cuisine))
        ) {
          code = "MENU_SCOPE_MISMATCH";
          status = "FAILED";
          result = undefined;
        }
      }
    } catch {
      status = mutations.has(name) ? "UNKNOWN" : "FAILED";
      code = status === "UNKNOWN" ? "OUTCOME_UNKNOWN" : "MCP_UNAVAILABLE";
      if (status === "UNKNOWN") ctx.unknown = true;
    }
  }
  const saved = await db.toolInvocation.update({
    where: { id: record.id },
    data: {
      duration_ms: Date.now() - start,
      status,
      error_code: code,
      result: result ?? { code },
    },
  });
  ctx.emit(code ? "tool_failed" : "tool_completed", publicTool(saved));
  if (code) {
    if (status === "UNKNOWN") {
      // Read only. Never issue the mutation again after an indeterminate response.
      if (!ctx.signal.aborted && ctx.count < 13) {
        if (name === "place_order") {
          const order = await db.order.findFirst({
            where: {
              user_id: run.user_id,
              confirmation_id: args.confirmation_id,
            },
            select: { id: true },
          });
          if (order) await dispatch(ctx, "track_order", { order_id: order.id });
        } else if (name === "cancel_order")
          await dispatch(ctx, "track_order", { order_id: args.order_id });
        else await dispatch(ctx, "view_cart");
      }
      throw new ServiceError(
        502,
        "The result is uncertain. Check cart and order history before making another change.",
        "OUTCOME_UNKNOWN",
      );
    }
    return { error: code };
  }
  if (name === "view_cart" || name === "add_to_cart") {
    ctx.cart = result;
    if (name === "add_to_cart") {
      ctx.changed ??= new Set();
      ctx.changed.add(args.dish_id);
      if (args.replacement_dish_id) ctx.changed.add(args.replacement_dish_id);
      ctx.emit("cart_updated", result);
      ctx.edited = true;
    }
  }
  if (result.order_id) {
    ctx.state.order_id = result.order_id;
    if (name === "place_order") ctx.emit("order_placed", result);
  }
  return result;
}
