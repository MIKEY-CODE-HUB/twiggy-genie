import { z } from "zod";
import {
  city,
  lat,
  lng,
  diet,
  allergen,
  spice,
  vegType,
  restaurantId,
  dishId,
  label,
} from "./fields.js";
import { restriction } from "./policy.js";

const quantity = z.int().min(1).max(99);
const amount = z.int32().nonnegative();
const id = z.uuid();
const time = z.iso.datetime();
export const empty = z.strictObject({});
const limits = {
  diet: diet.optional(),
  allergens: z.array(restriction).max(32).optional(),
  max_total_paise: amount.optional(),
  max_eta_minutes: amount.optional(),
  min_spice: spice.optional(),
  max_spice: spice.optional(),
};
export const constraints = z.strictObject(limits);
export const editInput = z.strictObject({
  operation: z
    .enum(["add", "set", "remove", "clear", "swap", "constraints"])
    .optional()
    .describe(
      "Default add increments. Set replaces quantity. Swap moves all units to replacement_dish_id. Clear also resets restrictions.",
    ),
  dish_id: dishId.optional(),
  quantity: quantity
    .optional()
    .describe("Positive units, default 1 on add. Required for set."),
  replacement_dish_id: dishId.optional(),
  replace_spice_at_revision: amount
    .optional()
    .describe(
      "Only after an explicit spice change. On swap or first add to an empty cart, replace both spice bounds at this view_cart revision. Supply the new bounds in constraints.",
    ),
  constraints: constraints
    .optional()
    .describe(
      "On add, set or swap, tighten existing limits. Operation constraints explicitly patches specified fields. Prices in paise.",
    ),
});
export const placeInput = z.strictObject({
  confirmation_id: id,
  high_value_ack: z
    .boolean()
    .optional()
    .describe(
      "True only after extra approval for total above 200000 paise. Never overrides budget.",
    ),
});
export const orderInput = z.strictObject({ order_id: id });

const delivery = z.strictObject({
  address_label: label,
  city,
  lat,
  lng,
  is_demo: z.boolean(),
});
const item = z.strictObject({
  dish_id: dishId,
  name: label,
  quantity,
  unit_price_paise: amount,
  line_total_paise: amount,
  details: z.strictObject({
    veg_type: vegType,
    jain_friendly: z.boolean(),
    allergens: z.array(allergen),
    spice_level: spice,
    prep_minutes: amount,
  }),
});
export const cartOutput = z.strictObject({
  cart_id: id.nullable(),
  revision: amount,
  restaurant_id: restaurantId.nullable(),
  restaurant_name: label.nullable(),
  items: z.array(item),
  total_paise: amount,
  eta_minutes: amount,
  travel_minutes: amount,
  constraints,
  effective: z.strictObject({
    diets: z.array(diet),
    allergens: z.array(allergen),
    max_total_paise: amount,
    max_eta_minutes: amount.nullable(),
    min_spice: spice,
    max_spice: spice,
  }),
  violations: z.array(z.string()),
});
export const previewOutput = z.strictObject({
  cart: cartOutput,
  delivery,
  confirmation_id: id,
  expires_at: time,
  total_paise: amount,
  eta_minutes: amount,
  requires_high_value_ack: z.boolean(),
});
export const status = z.enum([
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
]);
export const orderOutput = z.strictObject({
  order_id: id,
  restaurant_id: restaurantId,
  restaurant_name: label,
  status,
  delivery,
  items: z.array(item),
  total_paise: amount,
  eta_minutes: amount,
  created_at: time,
  events: z.array(z.strictObject({ status, occurred_at: time })).min(1),
});
