import { dietaryPolicy } from "../policy.js";
import { moment } from "../../shared/moments.js";
import { db } from "../db.js";
import { ServiceError, conflict } from "../errors.js";
import { dispatch } from "./dispatch.js";
import { advanceApproval, rememberQuote, publicAction } from "./store.js";
import { extractSafetyWithModel, retainedSafety } from "./safety-extract.js";
import { memory } from "./memory.js";
import {
  plan,
  planArgs,
  remember,
  units,
  limitsFromText,
  spicePreference,
  withoutSpice,
  merge,
} from "./planning.js";

import { isApproval } from "../../shared/approval.js";
export { isApproval };

const messages = {
  MENU_SCOPE_MISMATCH:
    "That menu did not match your requested restaurant or cuisine. Which menu should I check?",
  CHOOSE_REPLACEMENT:
    "Choose a replacement before reviewing the revised spice preference.",
  CART_STALE: "The cart changed. Choose a replacement again.",
  UNKNOWN_DISH_REFERENCE:
    "Which menu item do you mean? Please choose a dish from the current menu.",
  DUPLICATE_MUTATION:
    "I stopped a repeated edit. Check the quantity in your cart.",
  DIET_VIOLATION: "That dish conflicts with your diet.",
  ALLERGEN_VIOLATION: "That dish lists an allergen you exclude.",
  EXCLUDED_DISH_TERM:
    "You asked to skip that dish or ingredient in this conversation.",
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
  // A recently stated limit may be stricter than a cart built in another
  // turn. Never issue a Genie approval for a conflicting MCP quote.
  const limits = ctx.state.limits ?? {};
  const policy = dietaryPolicy(ctx.profile, limits);
  for (const { details } of quote.cart.items) {
    const reasons = policy(details);
    if (reasons.includes("diet")) return explain("DIET_VIOLATION");
    if (reasons.includes("allergen")) return explain("ALLERGEN_VIOLATION");
    if (
      details.spice_level < limits.min_spice ||
      details.spice_level > limits.max_spice
    )
      return explain("SPICE_VIOLATION");
  }
  if (quote.total_paise > limits.max_total_paise)
    return explain("BUDGET_EXCEEDED");
  if (quote.eta_minutes > limits.max_eta_minutes)
    return explain("ETA_EXCEEDED");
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
  const retained = retainedSafety(ctx.state.limits);
  ctx.state = {
    order_id: result.order_id,
    ...(Object.keys(retained).length ? { limits: retained } : {}),
  };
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
    ...(ctx.cart.restaurant_name
      ? { restaurant_name: ctx.cart.restaurant_name }
      : {}),
    max_price_paise: Math.max(0, Math.floor((cap - remaining) / quantity)),
  };
  const result = await dispatch(ctx, "search_restaurants", args);
  if (result.error) return explain(result.error);
  remember(ctx, "search_restaurants", result);
  return (
    explain("BUDGET_EXCEEDED") +
    (result.restaurants?.length
      ? " The cart is unchanged. Other options fit for " +
        quantity +
        " additional portion(s)."
      : " No matching option fits that quantity at up to " +
        money(args.max_price_paise) +
        " each. Would you like fewer portions?")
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
    const target = ctx.state.spice_edit?.dish_id;
    if (
      target &&
      !["clear", "remove"].includes(action.edit.operation) &&
      (action.edit.operation !== "swap" ||
        action.edit.dish_id !== target ||
        !ctx.state.options?.some(
          (d) => d.dish_id === action.edit.replacement_dish_id,
        ))
    )
      return explain("CHOOSE_REPLACEMENT");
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

// Resolve only unambiguous cart references. A follow-up can name a source
// ID or a word unique to one line, even when the display names overlap.
function referencedLine(items, text) {
  const ids = text.toUpperCase().match(/\bD\d{4}\b/g) ?? [];
  const words = new Set(text.toLowerCase().match(/[a-z]{3,}/g));
  const matches = items.filter((line) =>
    ids.length
      ? ids.includes(line.dish_id)
      : line.name
          .toLowerCase()
          .match(/[a-z]{3,}/g)
          ?.some((w) => words.has(w)),
  );
  if (matches.length === 1) return matches[0];
}

function askLine(ctx, kind, request) {
  ctx.state.awaiting = kind + "_item";
  ctx.state.line_request = {
    kind,
    revision: ctx.cart.revision,
    review: !!ctx.pending,
    ...request,
  };
  const lines = ctx.cart.items.map((i) => i.dish_id + " " + i.name).join(", ");
  return (ctx.hi ? "Kaunsi dish" : "Which dish") + " — " + lines + "?";
}

async function setQuantity(ctx, line, quantity, needsReview) {
  if (ctx.state.spice_edit?.dish_id) return explain("CHOOSE_REPLACEMENT");
  const args = planArgs(ctx, "add_to_cart", {
    operation: "set",
    dish_id: line.dish_id,
    quantity,
  });
  const result = await dispatch(ctx, "add_to_cart", args);
  if (result.error === "BUDGET_EXCEEDED")
    return quantity > line.quantity
      ? alternatives(ctx, quantity - line.quantity, ctx.cart.total_paise)
      : explain("BUDGET_EXCEEDED");
  if (result.error) return explain(result.error);
  remember(ctx, "add_to_cart", result);
  if (result.violations.length)
    return "Quantity reduced. " + explain(result.violations[0]);
  if (needsReview) return review(ctx);
  return (
    "Your cart now has " +
    quantity +
    " × " +
    line.name +
    ". Cart total " +
    money(result.total_paise) +
    "."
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
  const request = ctx.state.line_request;
  delete ctx.state.line_request;
  ctx.state.awaiting = null;
  if (
    ctx.state.spice_edit &&
    ctx.state.spice_edit.revision !== current.revision
  ) {
    delete ctx.state.spice_edit;
    ctx.state.limits = merge(
      current.constraints,
      withoutSpice(ctx.state.limits ?? {}),
    );
    ctx.state.options = [];
  }
  if (action) {
    if (request && action.type === "preview")
      return request.revision === current.revision
        ? askLine(ctx, request.kind, request)
        : explain("CART_STALE");
    return manual(ctx, action);
  }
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
  if (/^keep everything else (?:the )?same[.!]*$/i.test(text)) {
    if (ctx.state.spice_edit?.dish_id)
      return manual(ctx, {
        type: "menu",
        query: { restaurant_id: current.restaurant_id, eligible_only: true },
      });
    return "I’ll keep your current cart and preferences unchanged.";
  }
  const selected = referencedLine(current.items, text);
  const lineReply =
    request &&
    selected &&
    text
      .toLowerCase()
      .replace(/^(?:the |use )/, "")
      .replace(/[.!]+$/, "")
      .split(/\s+/)
      .every(
        (word) =>
          word === selected.dish_id.toLowerCase() ||
          selected.name.toLowerCase().split(/\s+/).includes(word),
      );
  if (lineReply && request.revision !== current.revision)
    return explain("CART_STALE");
  if (lineReply && request.kind === "quantity")
    return setQuantity(ctx, selected, request.quantity, request.review);
  if (
    (lineReply && request.kind === "remove") ||
    /^(?:please )?remove (?:that|this|the) (?:item|dish)[.!]*$/i.test(text)
  ) {
    if (!current.items.length) return explain("CART_EMPTY");
    const line = lineReply
      ? selected
      : current.items.length === 1
        ? current.items[0]
        : null;
    if (!line) return askLine(ctx, "remove");
    return manual(ctx, {
      type: "edit",
      edit: { operation: "remove", dish_id: line.dish_id },
    });
  }
  const quantity = units(text);
  const editQuantity =
    /^(?:(?:yes|haan|please)[, ]+)?(?:(?:but|lekin) )?(?:(?:make it|make that|change it to|quantity) \w+|(?:isko )?\w+ kar (?:do|dena)|\w+ (?:plates?|portions?) (?:chahiye|kar do))(?: please)?[.!]*$/i.test(
      text,
    ) && quantity;
  if (editQuantity) {
    if (current.items.length > 1) return askLine(ctx, "quantity", { quantity });
    if (!current.items.length) {
      ctx.state.awaiting = "quantity_item";
      ctx.state.quantity = quantity;
      return ctx.hi
        ? "Kis dish ki quantity badalni hai?"
        : "Which dish should I change the quantity for?";
    }
    return setQuantity(ctx, current.items[0], quantity, ctx.pending);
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
  const line = current.items.length === 1 ? current.items[0] : selected;
  const resolving = lineReply && request.kind === "spice";
  const preference = resolving ? request.text : text;
  if (
    /\b(?:mild (?:or|ya) spicy|spicy (?:or|ya) mild|(?:kam |zyada )?teekha ya (?:kam |zyada )?teekha)\b/i.test(
      preference,
    )
  )
    return ctx.hi
      ? "Kam teekha ya zyada teekha?"
      : "Would you prefer mild or spicy food?";
  const spice = spicePreference(preference, line?.details.spice_level);
  if (negated && spice)
    return "I’ll keep the cart unchanged. What would you like to see?";
  if (spice) {
    if (current.items.length && !line) {
      return askLine(ctx, "spice", { text });
    }
    if (
      line?.details.spice_level === 0 &&
      /\b(?:less spicy|kam teekha)\b/i.test(preference)
    )
      return "That dish is already at spice level 0. Would you like another dish?";
    ctx.state.options = [];
    ctx.state.spice_edit = {
      revision: current.revision,
      dish_id: line?.dish_id ?? null,
      review:
        !!ctx.pending ||
        !!ctx.state.spice_edit?.review ||
        !!(resolving && request.review),
    };
    if (line && /\b(?:make it mild|kam teekha chahiye)\b/i.test(text))
      ctx.swapping = true;
  }
  const safetyCheck = await extractSafetyWithModel(
    preference,
    ctx.model?.extractSafety,
    ctx.signal,
  );
  if (safetyCheck.excluded_terms?.length) {
    ctx.state.excluded_terms = [
      ...new Set([
        ...(ctx.state.excluded_terms ?? []),
        ...safetyCheck.excluded_terms,
      ]),
    ].sort();
  }
  ctx.state.limits = limitsFromText(
    preference,
    merge(ctx.state.limits ?? {}, {
      ...(safetyCheck.allergens.length
        ? { allergens: safetyCheck.allergens }
        : {}),
      ...(safetyCheck.diet ? { diet: safetyCheck.diet } : {}),
    }),
    spice,
  );
  if (safetyCheck.unverified_ingredients?.length) {
    const names = safetyCheck.unverified_ingredients.join(" and ");
    ctx.state.awaiting = "unverified_ingredient";
    return `I can't verify ${names} from this dataset because dishes only carry a jain_friendly flag rather than an ingredient list. Would you like me to filter to Jain-friendly dishes instead?`;
  }
  if (safetyCheck.uncertain) {
    const terms = safetyCheck.unknown_terms.length
      ? ` (${safetyCheck.unknown_terms.join(", ")})`
      : "";
    ctx.state.awaiting = "allergy_clarification";
    return `I want to be safe about your allergy${terms}. Which of our declared allergens (dairy, egg, gluten, peanut, shellfish, soy, tree_nut) should I exclude?`;
  }
  if (resolving)
    return manual(ctx, {
      type: "menu",
      query: { restaurant_id: current.restaurant_id, eligible_only: true },
    });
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
      const per =
        ctx.unitCeiling ??
        Math.max(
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
