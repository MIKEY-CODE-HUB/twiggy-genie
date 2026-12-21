import { db } from "../db.js";
import { conflict, notFound } from "../errors.js";
import { memory } from "./memory.js";

const active = ["REVIEW", "HIGH_VALUE"];
const summary = { id: true, title: true, updated_at: true };

export async function list(user_id, available) {
  return {
    available,
    usual: await memory(user_id),
    conversations: await db.conversation.findMany({
      where: { user_id },
      select: summary,
      orderBy: { updated_at: "desc" },
    }),
  };
}
export function newChat(user_id) {
  return db.conversation.create({ data: { user_id }, select: summary });
}

export function publicAction(action) {
  if (!action) return null;
  const quote = { ...action.quote };
  delete quote.confirmation_id;
  return { id: action.id, stage: action.stage, quote };
}

export function publicTool(tool) {
  const { id, name, status, error_code, duration_ms } = tool;
  const args = { ...tool.arguments };
  delete args.confirmation_id;
  const value = tool.result;
  let result = null;
  if (status === "SUCCEEDED") {
    if (name === "search_restaurants" || name === "get_menu") result = value;
    if (name === "add_to_cart" || name === "view_cart")
      result = { total_paise: value.total_paise, items: value.items };
    if (name === "preview_order")
      result = { total_paise: value.total_paise, expires_at: value.expires_at };
    if (value.order_id)
      result = {
        order_id: value.order_id,
        status: value.status,
        total_paise: value.total_paise,
      };
  }
  return { id, name, status, error_code, duration_ms, args, result };
}

export async function details(user_id, id) {
  const chat = await db.conversation.findFirst({
    where: { user_id, id },
    select: {
      ...summary,
      state: true,
      runs: {
        orderBy: { started_at: "asc" },
        include: {
          messages: { select: { role: true, text: true } },
          tools: { orderBy: { sequence: "asc" } },
        },
      },
      actions: { where: { stage: { in: active } }, take: 1 },
    },
  });
  if (!chat) notFound();
  return {
    id,
    title: chat.title,
    pending: publicAction(chat.actions[0]),
    state: chat.state,
    runs: chat.runs.map((run) => ({
      id: run.id,
      client_message_id: run.client_message_id,
      status:
        run.status === "ACTIVE" && run.deadline <= new Date()
          ? "FAILED"
          : run.status,
      error_code: run.error_code,
      messages: run.messages,
      tools: run.tools.map(publicTool),
    })),
  };
}

export function begin(user_id, conversation_id, input, text, model) {
  return db.$transaction(async (tx) => {
    // The short lock protects admission only. Network I/O starts after commit.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${user_id}::uuid FOR UPDATE`;
    const chat = await tx.conversation.findFirst({
      where: { id: conversation_id, user_id },
    });
    if (!chat) notFound();
    const old = await tx.agentRun.findFirst({
      where: { user_id, client_message_id: input.client_message_id },
    });
    if (old) {
      if (old.conversation_id !== conversation_id) notFound();
      return { duplicate: old.id };
    }
    const running = await tx.agentRun.findFirst({
      where: { user_id, status: "ACTIVE" },
    });
    if (running) {
      if (running.deadline > new Date())
        conflict(
          "TURN_BUSY",
          "Another conversation is working on this cart. Wait for it to finish.",
        );
      await tx.toolInvocation.updateMany({
        where: { run_id: running.id, status: "STARTED" },
        data: { status: "UNKNOWN", error_code: "OUTCOME_UNKNOWN" },
      });
      await tx.agentRun.update({
        where: { id: running.id },
        data: {
          status: "FAILED",
          finished_at: new Date(),
          error_code: "TURN_INTERRUPTED",
        },
      });
    }
    const pending = await tx.pendingAction.findFirst({
      where: { conversation_id, user_id, stage: { in: active } },
    });
    if (
      input.reply_to &&
      (pending?.id !== input.reply_to.id ||
        pending.stage !== input.reply_to.stage)
    ) {
      const prior = await tx.pendingAction.findFirst({
        where: { user_id, conversation_id, id: input.reply_to.id },
      });
      if (!prior) notFound();
      conflict(
        "APPROVAL_STALE",
        "This review has changed. Review your current cart again.",
      );
    }
    if (pending && !input.reply_to) {
      await tx.pendingAction.update({
        where: { id: pending.id },
        data: { stage: "STALE" },
      });
    }
    const run = await tx.agentRun.create({
      data: {
        user_id,
        conversation_id,
        client_message_id: input.client_message_id,
        model,
        deadline: new Date(Date.now() + 75000),
        messages: { create: { role: "USER", text } },
      },
    });
    await tx.conversation.update({
      where: { id: conversation_id },
      data: {
        title:
          chat.title === "New conversation" ? text.slice(0, 64) : chat.title,
        updated_at: new Date(),
      },
    });
    return { chat, run, pending };
  });
}

export async function finish(ctx, text, error_code) {
  const { run, state } = ctx;
  await db.$transaction(async (tx) => {
    const updated = await tx.agentRun.updateMany({
      where: { id: run.id, status: "ACTIVE" },
      data: {
        status: error_code ? "FAILED" : "DONE",
        finished_at: new Date(),
        error_code,
      },
    });
    if (!updated.count) return;
    await tx.message.create({
      data: { user_id: run.user_id, run_id: run.id, role: "ASSISTANT", text },
    });
    await tx.conversation.update({
      where: { id: run.conversation_id },
      data: { state },
    });
  });
}

export function rememberQuote(run, quote) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT user_id FROM "Profile" WHERE user_id=${run.user_id}::uuid FOR UPDATE`;
    const preview = await tx.orderPreview.findFirstOrThrow({
      where: { id: quote.confirmation_id, user_id: run.user_id },
      include: { cart: true },
    });
    const profile = await tx.profile.findUniqueOrThrow({
      where: { user_id: run.user_id },
    });
    if (
      preview.consumed_at ||
      preview.cart.revision !== preview.cart_revision ||
      profile.revision !== preview.profile_revision
    )
      conflict(
        "CONFIRMATION_STALE",
        "Your cart or profile changed. Request a new review.",
      );
    await tx.pendingAction.updateMany({
      where: { user_id: run.user_id, stage: { in: active } },
      data: { stage: "STALE" },
    });
    return tx.pendingAction.create({
      data: {
        user_id: run.user_id,
        conversation_id: run.conversation_id,
        confirmation_id: preview.id,
        quote,
        expires_at: preview.expires_at,
        revision: preview.cart_revision,
      },
    });
  });
}

export async function advanceApproval(action, stage) {
  const result = await db.pendingAction.updateMany({
    where: {
      id: action.id,
      user_id: action.user_id,
      conversation_id: action.conversation_id,
      stage: action.stage,
    },
    data: { stage },
  });
  if (!result.count)
    conflict("APPROVAL_STALE", "The review changed. Review the cart again.");
  return { ...action, stage };
}
