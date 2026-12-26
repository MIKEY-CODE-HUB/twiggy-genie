import { isDeepStrictEqual } from "node:util";
import { Prisma } from "@prisma/client";
import { db } from "./db.js";
import { config } from "./config.js";
import { travelMinutes } from "./catalogue.js";
import { dietaryPolicy, normalizeAllergens } from "./policy.js";
import { retainedSafety, strictestDiet } from "./agent/safety-extract.js";
import { cartOutput, constraints } from "./commerce-schemas.js";
import { ServiceError, conflict, notFound } from "./errors.js";

// A profile always exists, even before the first cart edit. Lock it first in
// every checkout transaction, so two edits and profile changes cannot interleave.
export function withCart(userId, work, now = Date.now) {
  return db.$transaction(async (tx) => {
    const rows =
      await tx.$queryRaw`SELECT user_id FROM "Profile" WHERE user_id=${userId}::uuid FOR UPDATE`;
    if (!rows.length) notFound();
    const profile = await tx.profile.findUniqueOrThrow({
      where: { user_id: userId },
    });
    const cart = await tx.cart.findUnique({
      where: { user_id: userId },
      include: { items: true },
    });
    const expired =
      cart?.constraints_expires_at &&
      cart.constraints_expires_at.getTime() <= now();
    const quantities = new Map(cart?.items.map((i) => [i.dish_id, i.quantity]));
    return work(tx, {
      profile,
      cart,
      quantities,
      limits: expired ? {} : constraints.parse(cart?.constraints ?? {}),
      now,
    });
  });
}

function invalid(message) {
  throw new ServiceError(400, message);
}

// Monotonic safety invariant: session allergens and diet can ONLY get stricter,
// even on operation: "constraints" or operation: "clear".
function mergeLimits(current, patch, tighten) {
  const next = { ...current, ...patch };
  if (patch.allergens !== undefined || current.allergens !== undefined) {
    const combined = normalizeAllergens([
      ...(current.allergens ?? []),
      ...(patch.allergens ?? []),
    ]);
    if (combined.length) next.allergens = combined;
    else delete next.allergens;
  }
  if (patch.diet !== undefined || current.diet !== undefined) {
    const chosen = strictestDiet(current.diet, patch.diet);
    if (chosen) next.diet = chosen;
  }
  if (tighten) {
    for (const key of [
      "max_total_paise",
      "max_eta_minutes",
      "max_spice",
      "min_spice",
    ]) {
      if (current[key] !== undefined && patch[key] !== undefined)
        next[key] = (key === "min_spice" ? Math.max : Math.min)(
          current[key],
          patch[key],
        );
    }
  }
  if (next.min_spice > next.max_spice) invalid("min_spice exceeds max_spice");
  return next;
}

function applyEdit(state, input) {
  const {
    operation = "add",
    dish_id,
    quantity,
    replacement_dish_id,
    constraints: patch,
  } = input;
  const { quantities } = state;
  if (
    operation === "clear" || operation === "constraints"
      ? dish_id !== undefined
      : !dish_id
  )
    invalid("Supply dish_id only for add, set, remove or swap");
  if ((operation === "swap") !== !!replacement_dish_id)
    invalid("Only swap requires replacement_dish_id");
  if (
    (operation === "set" && quantity === undefined) ||
    (!["add", "set"].includes(operation) && quantity !== undefined)
  )
    invalid("Set requires quantity. Only add and set accept quantity");
  if (operation === "constraints" && (!patch || !Object.keys(patch).length))
    invalid("Supply a constraints patch");
  if (patch && !["add", "constraints", "set", "swap"].includes(operation))
    invalid("Cannot attach restrictions to remove or clear");
  if (input.replace_spice_at_revision !== undefined) {
    if (
      !(operation === "swap" || (operation === "add" && !quantities.size)) ||
      (patch?.min_spice === undefined && patch?.max_spice === undefined)
    )
      invalid("Provide a new spice preference with a swap or first add");
    if (input.replace_spice_at_revision !== (state.cart?.revision ?? 0))
      conflict("CART_STALE", "The cart changed. Choose a replacement again.");
    // Only these two preferences can be replaced. Other limits still intersect.
    state.limits = { ...state.limits };
    delete state.limits.min_spice;
    delete state.limits.max_spice;
  }
  if (patch)
    state.limits = mergeLimits(
      state.limits,
      patch,
      operation !== "constraints",
    );

  if (operation === "clear") {
    quantities.clear();
    // Preserve monotonic session allergens and diet across clear.
    state.limits = retainedSafety(state.limits);
    return;
  }
  if (operation === "constraints") return;
  const previous = quantities.get(dish_id);
  if (operation !== "add" && !previous) notFound();
  if (operation === "remove" || operation === "swap")
    quantities.delete(dish_id);
  if (operation === "remove") return;
  if (replacement_dish_id === dish_id)
    invalid("Choose a different replacement dish");
  const target = replacement_dish_id ?? dish_id;
  const increment = operation === "swap" ? previous : (quantity ?? 1);
  const units =
    operation === "set" ? quantity : (quantities.get(target) ?? 0) + increment;
  if (units > 99) invalid("A dish can have at most 99 units");
  quantities.set(target, units);
}

const reasons = {
  RESTAURANT_CLOSED: "Restaurant is closed",
  CITY_MISMATCH: "Restaurant is outside the delivery city",
  DIET_VIOLATION: "An item conflicts with the diet",
  ALLERGEN_VIOLATION: "An item declares an excluded allergen",
  SPICE_VIOLATION: "An item falls outside the spice range",
  ETA_EXCEEDED: "Delivery estimate exceeds the limit",
  BUDGET_EXCEEDED: "The complete cart exceeds the spending limit",
};

export function requireValid(quote) {
  const code = quote.violations[0];
  if (code) conflict(code, reasons[code]);
}

// Lock only the catalogue rows used in this quote until the transaction ends.
async function catalogueRows(tx, ids) {
  if (!ids.length) return [];
  await tx.$queryRaw`SELECT d.id FROM "Dish" d JOIN "Restaurant" r ON r.id=d.restaurant_id
    WHERE d.id IN (${Prisma.join(ids)}) ORDER BY r.id,d.id FOR SHARE OF r,d`;
  const rows = await tx.dish.findMany({
    where: { id: { in: ids } },
    orderBy: { id: "asc" },
    include: { restaurant: { omit: { description: true } } },
  });
  if (rows.length !== ids.length) notFound();
  return rows;
}

export async function priceCart(tx, { cart, profile, quantities, limits }) {
  const rows = await catalogueRows(tx, [...quantities.keys()]);
  const restaurant = rows[0]?.restaurant;
  const effective = {
    diets: [...new Set([profile.diet, limits.diet].filter(Boolean))],
    allergens: normalizeAllergens([
      ...profile.allergens,
      ...(limits.allergens ?? []),
    ]),
    max_total_paise: Math.min(
      profile.budget_paise,
      limits.max_total_paise ?? Infinity,
    ),
    min_spice: limits.min_spice ?? 0,
    max_spice: limits.max_spice ?? 5,
    max_eta_minutes: limits.max_eta_minutes ?? null,
  };
  const assess = dietaryPolicy(profile, limits);
  const violations = new Set();
  const travel_minutes = restaurant
    ? travelMinutes(restaurant, profile, config.TRAVEL_KMPH)
    : 0;
  let total_paise = 0;
  let prep = 0;
  const items = rows.map((dish) => {
    if (
      dish.restaurant_id !== restaurant.id ||
      (cart?.restaurant_id && dish.restaurant_id !== cart.restaurant_id)
    )
      conflict(
        "CART_RESTAURANT_CONFLICT",
        "Explicitly clear the cart before changing restaurants",
      );
    if (!restaurant.is_open) violations.add("RESTAURANT_CLOSED");
    if (restaurant.city !== profile.city) violations.add("CITY_MISMATCH");
    for (const reason of assess(dish))
      violations.add(
        reason === "diet" ? "DIET_VIOLATION" : "ALLERGEN_VIOLATION",
      );
    if (
      dish.spice_level < effective.min_spice ||
      dish.spice_level > effective.max_spice
    )
      violations.add("SPICE_VIOLATION");
    const quantity = quantities.get(dish.id);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99)
      invalid("Invalid quantity");
    const line_total_paise = dish.price_paise * quantity;
    total_paise += line_total_paise;
    if (
      dish.price_paise < 1 ||
      !Number.isSafeInteger(total_paise) ||
      total_paise > 2147483647
    )
      conflict("PRICE_OUT_OF_RANGE", "Cart total cannot be represented");
    prep = Math.max(prep, dish.prep_minutes);
    const { veg_type, jain_friendly, spice_level, allergens, prep_minutes } =
      dish;
    return {
      dish_id: dish.id,
      name: dish.name,
      quantity,
      unit_price_paise: dish.price_paise,
      line_total_paise,
      details: {
        veg_type,
        jain_friendly,
        spice_level,
        allergens,
        prep_minutes,
      },
    };
  });
  const eta_minutes = travel_minutes + prep;
  if (total_paise > effective.max_total_paise)
    violations.add("BUDGET_EXCEEDED");
  if (eta_minutes > (limits.max_eta_minutes ?? Infinity))
    violations.add("ETA_EXCEEDED");
  return cartOutput.parse({
    cart_id: cart?.id ?? null,
    revision: cart?.revision ?? 0,
    restaurant_id: restaurant?.id ?? null,
    restaurant_name: restaurant?.name ?? null,
    items,
    total_paise,
    travel_minutes,
    eta_minutes,
    constraints: limits,
    effective,
    violations: [...violations],
  });
}

export function viewCart(userId, now = Date.now) {
  return withCart(userId, priceCart, now);
}

async function saveCart(tx, userId, quote, now = Date.now) {
  const { restaurant_id, items, constraints } = quote;
  const hasConstraints = Object.keys(constraints ?? {}).length > 0;
  const constraints_expires_at = hasConstraints
    ? new Date(now() + config.CART_CONSTRAINTS_TTL_SECONDS * 1000)
    : null;
  // Delete children before changing the parent restaurant composite key.
  if (quote.cart_id)
    await tx.cartItem.deleteMany({ where: { cart_id: quote.cart_id } });
  const cart = await tx.cart.upsert({
    where: { user_id: userId },
    create: {
      user_id: userId,
      restaurant_id,
      constraints,
      constraints_expires_at,
      revision: 1,
    },
    update: {
      restaurant_id,
      constraints,
      constraints_expires_at,
      revision: { increment: 1 },
    },
  });
  if (items.length)
    await tx.cartItem.createMany({
      data: items.map(({ dish_id, quantity }) => ({
        cart_id: cart.id,
        restaurant_id,
        dish_id,
        quantity,
      })),
    });
  return cartOutput.parse({
    ...quote,
    cart_id: cart.id,
    revision: cart.revision,
  });
}

export function editCart(userId, input, now = Date.now) {
  return withCart(
    userId,
    async (tx, state) => {
      // Under the same lock, distinguish a withdrawal from a new commitment.
      // A withdrawal cannot change another line or alter the saved limits.
      const previous = state.quantities.get(input.dish_id);
      const limits = state.limits;
      applyEdit(state, input);
      const withdrawal =
        input.operation === "remove" ||
        (input.operation === "set" &&
          input.quantity < previous &&
          isDeepStrictEqual(state.limits, limits));
      const quote = await priceCart(tx, state);
      if (!withdrawal) requireValid(quote);
      return saveCart(tx, userId, quote, state.now);
    },
    now,
  );
}

// Explicit UI-only action to remove a single temporary cart restriction.
// Never exposed as an MCP tool; profile restrictions always apply.
export function removeCartRestriction(
  userId,
  { kind, value },
  now = Date.now,
) {
  return withCart(
    userId,
    async (tx, state) => {
      if (kind === "allergen") {
        if (state.profile.allergens.includes(value))
          conflict(
            "PROFILE_RESTRICTION",
            "Saved profile allergens always apply. Update them in Profile.",
          );
        const remaining = (state.limits.allergens ?? []).filter(
          (a) => a !== value,
        );
        const next = { ...state.limits };
        if (remaining.length) next.allergens = remaining;
        else delete next.allergens;
        state.limits = next;
      } else if (kind === "diet") {
        if (state.profile.diet === value)
          conflict(
            "PROFILE_RESTRICTION",
            "Saved profile diet always applies. Update it in Profile.",
          );
        const next = { ...state.limits };
        if (next.diet === value) delete next.diet;
        state.limits = next;
      } else {
        invalid("Unsupported restriction kind");
      }
      const quote = await priceCart(tx, state);
      return saveCart(tx, userId, quote, state.now);
    },
    now,
  );
}
