import { moment } from "../../shared/moments.js";
import { db } from "../db.js";
import { ServiceError, conflict } from "../errors.js";
import { dispatch } from "./dispatch.js";
import { advanceApproval, rememberQuote, publicAction } from "./store.js";
import { memory } from "./memory.js";
import {
  plan,
  planArgs,
  remember,
  units,
  limitsFromText,
  spicePreference,
  merge,
} from "./planning.js";

import { isApproval } from "../../shared/approval.js";
export { isApproval };

const messages = {
  CHOOSE_REPLACEMENT:
    "Choose a replacement before reviewing the revised spice preference.",
  CART_STALE: "The cart changed. Choose a replacement again.",
  UNKNOWN_DISH_REFERENCE:
    "Which menu item do you mean? Please choose a dish from the current menu.",
  DUPLICATE_MUTATION:
    "I stopped a repeated edit. Check the quantity in your cart.",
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
  ctx.state.quantity = quantity;
  const { max_total_paise, ...limits } = merge(
    ctx.cart.constraints,
    ctx.state.limits ?? {},
  );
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
    const revision = action.edit.replace_spice_at_revision;
    if (
      revision !== undefined &&
      (revision !== ctx.state.spice_edit?.revision ||
        action.edit.dish_id !== ctx.state.spice_edit?.dish_id ||
        !ctx.state.options?.some(
          (o) => o.dish_id === action.edit.replacement_dish_id,
        ))
    )
      return explain("CART_STALE");
    const args = planArgs(ctx, "add_to_cart", action.edit);
    const result = await dispatch(ctx, "add_to_cart", args, {
      explicit: true,
    });
    if (result.error) return explain(result.error);
    remember(ctx, "add_to_cart", result);
    if (ctx.spiceSwapped) return review(ctx);
    if (result.violations.length)
      return "Cart updated. " + explain(result.violations[0]);
    return result.items.length
      ? "Cart updated. Your total is " + money(result.total_paise) + "."
      : "Your cart is empty.";
  }
  if (type === "moment") {
    const { label, cuisine, dish } = moment();
    const scope = ctx.cart.restaurant_name
      ? { restaurant_name: ctx.cart.restaurant_name }
      : {};
    for (const filter of [{ dish_name: dish }, { cuisine }, {}]) {
      const args = planArgs(ctx, "search_restaurants", { ...scope, ...filter });
      const result = await dispatch(ctx, "search_restaurants", args);
      if (result.error) return explain(result.error);
      remember(ctx, "search_restaurants", result);
      if (ctx.state.options.length) {
        const reason = filter.dish_name ?? filter.cuisine;
        return (
          label +
          " · India time. " +
          (reason
            ? "I looked for " +
              reason +
              " options that fit your current limits."
            : "My first picks didn’t fit. Here are other available choices within your limits.")
        );
      }
    }
    return "No eligible suggestions fit the current cart and limits.";
  }
  if (type === "usual") return usual(ctx);
  const tool = type === "browse" ? "search_restaurants" : "get_menu";
  const args = planArgs(ctx, tool, action.query);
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
  if (
    ctx.cart.restaurant_id &&
    ctx.cart.restaurant_id !== favorite.restaurant_id
  )
    return explain("CART_RESTAURANT_CONFLICT");
  ctx.state.quantity = 1;
  const args = planArgs(ctx, "get_menu", {
    restaurant_id: favorite.restaurant_id,
    dish_name: favorite.name,
    eligible_only: true,
  });
  const result = await dispatch(ctx, "get_menu", args);
  if (result.error) return explain(result.error);
  const item = result.dishes.find((d) => d.id === favorite.dish_id);
  if (
    !item ||
    ctx.cart.violations.length ||
    ctx.cart.total_paise + item.price_paise > ctx.cart.effective.max_total_paise
  )
    return "Your usual dish doesn’t fit the current menu, cart or spending limit. Would you like another option?";
  remember(ctx, "get_menu", { ...result, dishes: [item] });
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
  ctx.state.awaiting = null;
  if (
    ctx.state.spice_edit &&
    ctx.state.spice_edit.revision !== current.revision
  ) {
    delete ctx.state.spice_edit;
    ctx.state.limits = current.constraints;
    ctx.state.options = [];
  }
  if (action) return manual(ctx, action);
  if (!ctx.model)
    throw new ServiceError(
      503,
      "Gemini setup is required. Browse the menu or use your cart instead.",
      "AI_CONFIG_REQUIRED",
    );
  if (isApproval(text))
    return "There’s no active review attached to this reply. What would you like to change or review?";
  if (
    /^(?:what(?:'s| is) in my cart|show (?:me )?my cart|cart mein kya hai)[.!?]*$/i.test(
      text,
    )
  ) {
    return current.items.length
      ? current.items.map((i) => i.quantity + " × " + i.name).join(", ") +
          " · " +
          money(current.total_paise)
      : explain("CART_EMPTY");
  }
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
    /^(?:(?:yes|haan|please)[, ]+)?(?:(?:but|lekin) )?(?:(?:make it|make that|change it to|quantity) \w+|(?:isko )?\w+ kar (?:do|dena)|\w+ (?:plates?|portions?) (?:chahiye|kar do))(?: please)?[.!]*$/i.test(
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
    if (result.violations.length)
      return "Quantity reduced. " + explain(result.violations[0]);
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
  const negated =
    /\b(?:don['’]?t|do not|never|mat|nahi)\s*(?:swap|replace|change|badlo)|\b(?:swap|change|badal\w*)\s+mat\b/i.test(
      text,
    );
  ctx.swapping =
    !negated &&
    /\b(swap|replace|instead|badlo|ki jagah|ke badle)\b/i.test(text);
  if (limitsFromText(text, {}).max_total_paise > ctx.profile.budget_paise) {
    return (
      "Your saved budget is " +
      money(ctx.profile.budget_paise) +
      ". You can change it in Profile or ask for something within that amount."
    );
  }
  const line =
    current.items.length === 1
      ? current.items[0]
      : current.items.find((i) => text.toUpperCase().includes(i.dish_id));
  const spice = spicePreference(text, line?.details.spice_level);
  if (negated && spice)
    return "I’ll keep the cart unchanged. What would you like to see?";
  if (spice) {
    if (current.items.length && !line) {
      ctx.state.awaiting = "spice_item";
      return ctx.hi
        ? "Kis dish ka spice badalna hai?"
        : "Which dish should I change the spice level for?";
    }
    if (line?.details.spice_level === 0 && /\bless spicy\b/i.test(text))
      return "That dish is already at spice level 0. Would you like another dish?";
    ctx.state.options = [];
    ctx.state.spice_edit = {
      revision: current.revision,
      dish_id: line?.dish_id ?? null,
      review: !!ctx.pending || !!ctx.state.spice_edit?.review,
    };
    if (line && /\b(?:make it mild|kam teekha chahiye)\b/i.test(text))
      ctx.swapping = true;
  }
  ctx.state.limits = limitsFromText(text, ctx.state.limits ?? {}, spice);
  const answer = await plan(ctx, text);
  if (ctx.edited && ctx.cart.violations.length)
    return "Cart updated. " + explain(ctx.cart.violations[0]);
  if (
    ctx.spiceSwapped ||
    ctx.preview ||
    (ctx.edited && ctx.pending && ctx.cart.items.length)
  )
    return review(ctx);
  if (ctx.failed === "BUDGET_EXCEEDED" && !ctx.edited)
    return alternatives(ctx, ctx.state.quantity, current.total_paise);
  if (ctx.failed && !ctx.edited) return explain(ctx.failed);
  if (ctx.edited && ctx.failed)
    return (
      "Some changes went through. " +
      explain(ctx.failed) +
      " Your cart total is " +
      money(ctx.cart.total_paise) +
      "."
    );
  if (ctx.edited)
    return (
      "Cart updated. Your current total is " + money(ctx.cart.total_paise) + "."
    );
  if (ctx.emptySearch) {
    ctx.state.awaiting = "preference";
    if (ctx.state.quantity > 1) {
      const cap = Math.min(
        current.effective.max_total_paise,
        ctx.state.limits?.max_total_paise ?? Infinity,
      );
      const per = Math.max(
        0,
        Math.floor((cap - current.total_paise) / ctx.state.quantity),
      );
      return ctx.hi
        ? "In limits mein match nahi mila. Quantity kam karein?"
        : "No eligible match for " +
            ctx.state.quantity +
            " portions at up to " +
            money(per) +
            " each with the current filters. Would you like fewer portions?";
    }
    return ctx.hi
      ? "In filters ke saath koi eligible match nahi mila. Koi aur dish ya cuisine dekhein?"
      : "No eligible match for that search in the current catalogue. Would you like to try a different dish or cuisine?";
  }
  if (answer.endsWith("?")) ctx.state.awaiting = "clarification";
  return (
    answer || "Check the current cart or choose a menu option to continue."
  );
}
