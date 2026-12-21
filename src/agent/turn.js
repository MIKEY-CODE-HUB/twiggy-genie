import { db } from "../db.js";
import { ServiceError, conflict } from "../errors.js";
import { dispatch } from "./dispatch.js";
import { advanceApproval, rememberQuote, publicAction } from "./store.js";
import { memory } from "./memory.js";
import { plan, remember, units, limitsFromText } from "./planning.js";

const yes =
  /^(yes|yes please|yes,? (?:place|confirm) (?:it|the order)|confirm|place it|haan|haan ji|ha(?:an|n),? (?:kar do|order kar do)|bilkul|हाँ)[.!\s]*$/iu;
export const isApproval = (text) => yes.test(text.trim());

const messages = {
  DIET_VIOLATION: "That dish conflicts with your diet.",
  ALLERGEN_VIOLATION: "That dish lists an allergen you exclude.",
  CART_RESTAURANT_CONFLICT:
    "Your cart belongs to another restaurant. Clear it explicitly to switch.",
  BUDGET_EXCEEDED:
    "That would exceed your spending limit. Choose a lower-priced item or review your budget in Profile.",
  CART_EMPTY: "Your cart is empty. Which dish would you like?",
  RESTAURANT_CLOSED: "The restaurant is closed.",
  CITY_MISMATCH: "That restaurant is outside your delivery city.",
  ETA_EXCEEDED: "Delivery would take longer than requested.",
  SPICE_VIOLATION: "That dish falls outside your spice range.",
  APPROVAL_REQUIRED: "Use the review card to approve a specific quote.",
  EXPLICIT_ACTION_REQUIRED:
    "Use the cart or order controls to confirm that action.",
  CANCELLATION_CLOSED:
    "Preparation has started, so this order can no longer be cancelled.",
  CONFIRMATION_ALREADY_USED: "This review has already been used. Check Orders.",
  NOT_FOUND: "I couldn’t find that item or order.",
  MCP_UNAVAILABLE: "The catalogue service is unavailable. Try again shortly.",
};
const explain = (code) =>
  messages[code] ??
  "I couldn’t complete that action. Check the cart and try a different request.";
const money = (value) => "₹" + (value / 100).toLocaleString("en-IN");

async function review(ctx, reason = "") {
  const quote = ctx.preview ?? (await dispatch(ctx, "preview_order"));
  if (quote.error) return reason + explain(quote.error);
  const action = await rememberQuote(ctx.run, quote);
  ctx.state.awaiting = "approval";
  ctx.emit("preview_ready", publicAction(action));
  ctx.emit("approval_required", publicAction(action));
  return (
    reason +
    (ctx.hi
      ? "Total " +
        money(quote.total_paise) +
        " hai. Review karke confirm karein."
      : "Please review the " +
        money(quote.total_paise) +
        " total and delivery details before confirming.")
  );
}

async function approve(ctx) {
  const { pending } = ctx;
  if (!pending) conflict("APPROVAL_STALE", "There is no current review.");
  if (pending.expires_at <= new Date()) {
    await advanceApproval(pending, "STALE");
    return review(ctx, "That review expired. ");
  }
  if (pending.stage === "REVIEW" && pending.quote.requires_high_value_ack) {
    const next = await advanceApproval(pending, "HIGH_VALUE");
    ctx.emit("approval_required", publicAction(next));
    ctx.state.awaiting = "high_value";
    return (
      "The total is " +
      money(pending.quote.total_paise) +
      ", above ₹2,000. Please give a second, separate approval."
    );
  }
  const claim = await advanceApproval(pending, "CLAIMED");
  const result = await dispatch(
    ctx,
    "place_order",
    {
      confirmation_id: claim.confirmation_id,
      ...(pending.stage === "HIGH_VALUE" ? { high_value_ack: true } : {}),
    },
    { claim },
  );
  await advanceApproval(claim, "CLOSED");
  ctx.state.awaiting = null;
  if (["CONFIRMATION_STALE", "CONFIRMATION_EXPIRED"].includes(result.error))
    return review(ctx, "The quote changed or expired. ");
  if (result.error) return explain(result.error);
  ctx.state = { order_id: result.order_id };
  return ctx.hi
    ? "Simulated order place ho gaya. Total " + money(result.total_paise) + "."
    : "Simulated order placed for " +
        money(result.total_paise) +
        ". Follow its progress here.";
}

async function alternatives(ctx, quantity, remaining) {
  const { max_total_paise, ...limits } = ctx.cart.constraints;
  const cap = Math.min(
    max_total_paise ?? Infinity,
    ctx.cart.effective.max_total_paise,
  );
  const args = {
    ...limits,
    max_price_paise: Math.max(0, Math.floor((cap - remaining) / quantity)),
  };
  const result = await dispatch(ctx, "search_restaurants", args);
  remember(ctx, "search_restaurants", result);
  return (
    explain("BUDGET_EXCEEDED") +
    (result.restaurants?.length
      ? " Here are some options priced for " + quantity + " units."
      : "")
  );
}
async function manual(ctx, action) {
  const { type } = action;
  if (type === "approve") return approve(ctx);
  if (type === "preview") return review(ctx);
  if (type === "cancel") {
    const result = await dispatch(
      ctx,
      "cancel_order",
      { order_id: action.order_id },
      { explicit: true },
    );
    return result.error
      ? explain(result.error)
      : "The simulated order is cancelled.";
  }
  if (type === "edit") {
    const result = await dispatch(ctx, "add_to_cart", action.edit, {
      explicit: true,
    });
    if (result.error) return explain(result.error);
    remember(ctx, "add_to_cart", result);
    return result.items.length
      ? "Cart updated. Your total is " + money(result.total_paise) + "."
      : "Your cart is empty.";
  }
  if (type === "usual") return usual(ctx);
  const args = action.query ?? {};
  const tool = type === "browse" ? "search_restaurants" : "get_menu";
  const result = await dispatch(ctx, tool, args);
  if (result.error) return explain(result.error);
  remember(ctx, tool, result);
  return ctx.state.options.length
    ? "Here are the matches from the current menu."
    : "No eligible dishes match those filters. Try another cuisine or check your profile.";
}

async function usual(ctx) {
  const favorite = await memory(ctx.run.user_id);
  if (!favorite)
    return "I can’t identify one usual dish from your delivered orders yet. Which dish do you mean?";
  const args = { restaurant_id: favorite.restaurant_id, eligible_only: true };
  const result = await dispatch(ctx, "get_menu", args);
  if (result.error) return explain(result.error);
  const item = result.dishes.find((d) => d.id === favorite.dish_id);
  if (
    !item ||
    ctx.cart.total_paise + item.price_paise >
      ctx.cart.effective.max_total_paise ||
    (ctx.cart.restaurant_id &&
      ctx.cart.restaurant_id !== favorite.restaurant_id)
  )
    return "Your usual dish doesn’t fit the current menu, cart or spending limit. Would you like another option?";
  remember(ctx, "get_menu", result);
  ctx.state.usual_id = item.id;
  return (
    item.name +
    " appears in " +
    favorite.count +
    " delivered orders. It’s " +
    money(item.price_paise) +
    " today. Use Add to choose it again."
  );
}

export async function executeTurn(ctx, input) {
  const { action, text = "" } = input;
  ctx.hi =
    /\b(haan|mujhe|karo|chahiye|teekha|kuch|kar do|dikhao|batao|hai)\b/i.test(
      text,
    );
  if (action?.type === "approve" || (input.reply_to && isApproval(text)))
    return approve(ctx);
  const current = await dispatch(ctx, "view_cart");
  if (current.error)
    throw new ServiceError(502, explain(current.error), current.error);
  if (action) return manual(ctx, action);
  if (!ctx.model)
    throw new ServiceError(
      503,
      "Gemini setup is required. Browse the menu or use your cart instead.",
      "AI_CONFIG_REQUIRED",
    );
  ctx.state.awaiting = null;
  if (isApproval(text))
    return "There’s no active review attached to this reply. What would you like to change or review?";
  if (/^(?:my usual|order my usual|mera usual|wahi purana)[.!?]*$/i.test(text))
    return usual(ctx);
  if (
    /^(?:something nice|kuch acha|kuch accha|kuch achha)[.!?]*$/i.test(text)
  ) {
    ctx.state.awaiting = "preference";
    return ctx.hi
      ? "Kuch halka ya filling chahiye?"
      : "Would you prefer a light snack or a filling meal?";
  }
  const quantity = units(text);
  const editQuantity =
    /\b(make it|make that|change it to|quantity|kar do|kar dena)\b/i.test(
      text,
    ) && quantity;
  if (editQuantity) {
    if (current.items.length !== 1) {
      ctx.state.awaiting = "quantity_item";
      ctx.state.quantity = quantity;
      return ctx.hi
        ? "Kis dish ki quantity badalni hai?"
        : "Which dish should I change the quantity for?";
    }
    const line = current.items[0];
    const result = await dispatch(ctx, "add_to_cart", {
      operation: "set",
      dish_id: line.dish_id,
      quantity,
    });
    if (result.error === "BUDGET_EXCEEDED")
      return alternatives(ctx, quantity, 0);
    if (result.error) return explain(result.error);
    remember(ctx, "add_to_cart", result);
    if (ctx.pending) return review(ctx);
    return (
      "Your cart now has " +
      quantity +
      " × " +
      line.name +
      " for " +
      money(result.total_paise) +
      "."
    );
  }
  const latest = await db.order.findMany({
    where: { user_id: ctx.run.user_id },
    orderBy: { created_at: "desc" },
    take: 2,
    select: { id: true },
  });
  ctx.latest =
    ctx.state.order_id ?? (latest.length === 1 ? latest[0].id : null);
  if (
    /^(?:cancel (?:that|my|the) order|order cancel kar do|where is my order|mera order kahan hai)[.!?]*$/i.test(
      text,
    )
  ) {
    if (!ctx.latest) return "Which order do you mean? Select it in Orders.";
    const order = await dispatch(ctx, "track_order", { order_id: ctx.latest });
    if (order.error) return explain(order.error);
    if (/cancel/i.test(text))
      return "Select Cancel order on this order to confirm cancellation.";
    return ctx.hi
      ? "Aapka order status hai " + order.status + "."
      : "Your simulated order is " +
          order.status.toLowerCase().replaceAll("_", " ") +
          ".";
  }
  ctx.state.quantity = quantity ?? ctx.state.quantity ?? 1;
  ctx.state.limits = limitsFromText(text, ctx.state.limits ?? {});
  ctx.swapping = /\b(swap|replace|instead|badlo)\b/i.test(text);
  if (ctx.state.limits.max_total_paise > ctx.profile.budget_paise) {
    ctx.state.limits.max_total_paise = ctx.profile.budget_paise;
    return (
      "Your saved budget is " +
      money(ctx.profile.budget_paise) +
      ". You can change it in Profile or ask for something within that amount."
    );
  }
  const answer = await plan(ctx, text);
  if (ctx.preview || (ctx.edited && ctx.pending && ctx.cart.items.length))
    return review(ctx);
  if (ctx.failed === "BUDGET_EXCEEDED" && !ctx.edited)
    return alternatives(ctx, ctx.state.quantity, current.total_paise);
  if (ctx.failed && !ctx.edited) return explain(ctx.failed);
  if (ctx.edited)
    return (
      "Cart updated. Your current total is " + money(ctx.cart.total_paise) + "."
    );
  if (answer.endsWith("?")) ctx.state.awaiting = "clarification";
  return (
    answer || "Check the current cart or choose a menu option to continue."
  );
}
