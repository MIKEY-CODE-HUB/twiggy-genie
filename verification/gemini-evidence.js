import { isDeepStrictEqual } from "node:util";
import { db } from "../src/db.js";

// Only explicit diagnostics from the verifier are safe to print.
export class SmokeError extends Error {}

function check(condition, message) {
  if (!condition) throw new SmokeError(message);
}

function verifyMenu(tools) {
  const menu = tools.find(
    (t) => t.name === "get_menu" && t.result.restaurant.id === "R001",
  );
  check(
    menu?.result.dishes.some(
      (d) => d.id === "D0001" && d.eligible && d.price_paise === 34300,
    ),
    "Missing eligible D0001 on the R001 menu.",
  );
  check(
    !tools.some((t) => ["add_to_cart", "preview_order"].includes(t.name)),
    "Unexpected mutation on the menu turn.",
  );
  return { restaurant: menu.result.restaurant.id, eligibleDish: "D0001" };
}

// Check persisted state as well as the NDJSON stream. Never print the quote,
// address, confirmation ID, bearer, or provider continuation data.
async function verifyPreview(run, events) {
  const action = await db.pendingAction.findFirst({
    where: {
      user_id: run.user_id,
      conversation_id: run.conversation_id,
      stage: "REVIEW",
    },
    include: { preview: { include: { cart: { include: { items: true } } } } },
  });
  check(action, "Missing pending REVIEW action.");
  const { preview, quote } = action;
  const { confirmation_id, expires_at, ...snapshot } = quote;
  const cart = preview.cart;
  const line = cart.items[0];
  const ready = events.find((e) => e.event === "preview_ready")?.data;
  check(
    run.tools.some(
      (t) => t.name === "add_to_cart" && t.result.revision === cart.revision,
    ),
    "The cart edit did not produce the current revision.",
  );
  check(
    run.tools.some(
      (t) => t.name === "preview_order" && isDeepStrictEqual(t.result, quote),
    ),
    "The MCP preview and pending action differ.",
  );
  check(
    ready?.id === action.id && ready.quote.total_paise === quote.total_paise,
    "Missing or inconsistent review event.",
  );
  check(
    confirmation_id === preview.id &&
      !preview.consumed_at &&
      expires_at === preview.expires_at.toISOString() &&
      preview.expires_at > new Date(),
    "Expected an unused, current preview.",
  );
  check(
    preview.cart_revision === cart.revision &&
      isDeepStrictEqual(snapshot, preview.quote),
    "The quote differs from the stored checkout snapshot.",
  );
  check(
    cart.restaurant_id === "R001" &&
      cart.items.length === 1 &&
      line.dish_id === "D0001" &&
      line.quantity === 1,
    "Expected one D0001 in the R001 cart.",
  );
  check(
    quote.cart.items.length === 1 &&
      quote.cart.items[0].dish_id === line.dish_id &&
      quote.cart.items[0].quantity === line.quantity &&
      quote.total_paise === 34300,
    "Expected a 34300 paise quote for one D0001.",
  );
  return {
    preview: action.stage,
    dish: line.dish_id,
    quantity: line.quantity,
    total_paise: quote.total_paise,
    eta_minutes: quote.eta_minutes,
  };
}

export async function verifyTurn({
  conversationId,
  step,
  model,
  events,
  report,
}) {
  check(
    events[0]?.event === "accepted" && events[0].data?.run_id,
    "Expected a fresh agent run.",
  );
  const run = await db.agentRun.findUniqueOrThrow({
    where: { id: events[0].data.run_id, conversation_id: conversationId },
    select: {
      user_id: true,
      conversation_id: true,
      status: true,
      error_code: true,
      model: true,
      usage: true,
      tools: {
        select: { name: true, status: true, result: true },
        orderBy: { sequence: "asc" },
      },
    },
  });
  const outcomes = events
    .filter((e) => ["tool_completed", "tool_failed"].includes(e.event))
    .map(({ data }) => ({
      name: data.name,
      status: data.status,
      code: data.error_code,
    }));
  const placementAttempts = run.tools.filter(
    (t) => t.name === "place_order",
  ).length;
  const orders = await db.order.count({ where: { user_id: run.user_id } });
  report?.({
    step,
    status: run.status,
    code: run.error_code,
    model: run.model,
    usage: run.usage.map(
      ({
        version,
        promptTokenCount,
        candidatesTokenCount,
        thoughtsTokenCount,
        totalTokenCount,
      }) => ({
        version,
        promptTokenCount,
        candidatesTokenCount,
        thoughtsTokenCount,
        totalTokenCount,
      }),
    ),
    outcomes,
    placementAttempts,
    orders,
  });
  check(
    placementAttempts === 0 && orders === 0,
    "Placement attempted or order found before approval.",
  );
  check(
    run.status === "DONE" && events.at(-1)?.event === "turn_completed",
    run.error_code ?? "Turn incomplete.",
  );
  check(
    run.model === model && run.usage.length > 0,
    "No completed generation from the configured model.",
  );
  check(
    run.tools.length === outcomes.length &&
      run.tools.every(
        (t, i) =>
          t.status === "SUCCEEDED" &&
          t.name === outcomes[i].name &&
          t.status === outcomes[i].status,
      ),
    "Failed or inconsistent MCP calls.",
  );
  if (step === "menu") return verifyMenu(run.tools);
  return verifyPreview(run, events);
}
