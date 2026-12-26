import { isDeepStrictEqual } from "node:util";
import { config } from "./config.js";
import { withCart, priceCart, requireValid } from "./cart.js";
import { retainedSafety } from "./agent/safety-extract.js";
import { previewOutput } from "./commerce-schemas.js";
import { readOrder } from "./orders.js";
import { conflict, notFound } from "./errors.js";

const highValue = 200000;
function stale() {
  conflict(
    "CONFIRMATION_STALE",
    "The cart, profile or quote changed. Review a new preview.",
  );
}
function expired() {
  conflict(
    "CONFIRMATION_EXPIRED",
    "Confirmation expired. Review a new preview.",
  );
}
function used() {
  conflict(
    "CONFIRMATION_ALREADY_USED",
    "This confirmation was already consumed.",
  );
}

async function quoteForCheckout(tx, state) {
  if (!state.quantities.size)
    conflict("CART_EMPTY", "Add a dish before previewing an order");
  const cart = await priceCart(tx, state);
  requireValid(cart);
  const { address_label, city, lat, lng, is_demo } = state.profile;
  return {
    cart,
    delivery: { address_label, city, lat, lng, is_demo },
    total_paise: cart.total_paise,
    eta_minutes: cart.eta_minutes,
    requires_high_value_ack: cart.total_paise > highValue,
  };
}

export function previewOrder(userId, now = Date.now) {
  return withCart(userId, (tx, state) => savePreview(tx, state, userId, now));
}

export async function savePreview(tx, state, userId, now = Date.now) {
  const quote = await quoteForCheckout(tx, state);
  const expires_at = new Date(now() + config.PREVIEW_TTL_SECONDS * 1000);
  const preview = await tx.orderPreview.create({
    data: {
      ...(state.group
        ? { group_id: state.group.id, participants: state.participants }
        : { cart_id: state.cart.id }),
      user_id: userId,
      cart_revision: state.cart.revision,
      profile_revision: state.profile.revision,
      quote,
      expires_at,
    },
  });
  return previewOutput.parse({
    ...quote,
    confirmation_id: preview.id,
    expires_at: expires_at.toISOString(),
  });
}

export function placeOrder(userId, input, now = Date.now) {
  return withCart(userId, (tx, state) =>
    consumePreview(tx, state, userId, input, now),
  );
}

// The caller holds either the personal cart lock or the group and all profile locks.
export async function consumePreview(
  tx,
  state,
  userId,
  { confirmation_id, high_value_ack = false, stage },
  now = Date.now,
) {
  const where = {
    id: confirmation_id,
    user_id: userId,
    group_id: state.group?.id ?? null,
  };
  const preview = await tx.orderPreview.findFirst({ where });
  if (!preview) notFound();
  if (preview.consumed_at) used();
  if (preview.expires_at.getTime() <= now()) expired();
  if (
    (state.group
      ? !isDeepStrictEqual(state.participants, preview.participants)
      : preview.cart_id !== state.cart?.id) ||
    preview.cart_revision !== state.cart.revision ||
    preview.profile_revision !== state.profile.revision
  )
    stale();

  const quote = await quoteForCheckout(tx, state);
  if (!isDeepStrictEqual(quote, preview.quote)) stale();
  if (state.group) {
    if (stage !== (preview.reviewed ? "HIGH_VALUE" : "REVIEW")) stale();
    if (quote.requires_high_value_ack && !preview.reviewed) {
      await tx.orderPreview.update({
        where: { id: preview.id },
        data: { reviewed: true },
      });
      return { stage: "HIGH_VALUE", total_paise: quote.total_paise };
    }
    high_value_ack = preview.reviewed;
  }
  if (quote.requires_high_value_ack && high_value_ack !== true)
    conflict(
      "HIGH_VALUE_ACK_REQUIRED",
      "Obtain extra approval above ₹2,000 and set high_value_ack to true",
    );

  // Recheck time after catalogue locks, then atomically claim this exact preview.
  const created_at = new Date(now());
  if (preview.expires_at <= created_at) expired();
  const claimed = await tx.orderPreview.updateMany({
    where: { ...where, consumed_at: null, expires_at: { gt: created_at } },
    data: { consumed_at: created_at },
  });
  if (!claimed.count) used();
  const { cart, delivery, total_paise, eta_minutes } = quote;
  const step_ms = config.ORDER_STEP_MS;
  const order = await tx.order.create({
    data: {
      confirmation_id,
      user_id: userId,
      restaurant_id: cart.restaurant_id,
      restaurant_name: cart.restaurant_name,
      delivery,
      total_paise,
      eta_minutes,
      high_value_ack,
      created_at,
      step_ms,
      next_at: new Date(created_at.getTime() + step_ms),
      items: { create: cart.items },
      events: { create: { status: "PLACED", occurred_at: created_at } },
    },
  });
  if (state.group) {
    await tx.groupMeal.update({
      where: { id: state.group.id },
      data: { ordered: true, invite: null, revision: { increment: 1 } },
    });
    return { stage: "ORDERED", order_id: order.id };
  }
  await tx.cartItem.deleteMany({ where: { cart_id: state.cart.id } });
  await tx.cart.update({
    where: { id: state.cart.id },
    data: {
      revision: { increment: 1 },
      restaurant_id: null,
      // Preserve monotonic session allergens and diet across checkout.
      constraints: retainedSafety(state.limits),
    },
  });
  return readOrder(tx, userId, order.id);
}
