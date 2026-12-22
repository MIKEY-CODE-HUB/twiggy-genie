import { z } from "zod";
import {
  city,
  diet,
  allergen,
  vegType,
  rating,
  spice,
  band,
  dishId,
  restaurantId,
  label,
} from "./fields.js";
import { restriction } from "./policy.js";

const paise = z.int32().nonnegative();
const minutes = z.int32().nonnegative();
const dishFilters = {
  dish_name: label.optional().describe("Case-insensitive substring"),
  diet: diet.optional().describe("Additional diet restriction"),
  allergens: z
    .array(restriction)
    .max(32)
    .optional()
    .describe("Additional allergens to exclude"),
  max_price_paise: paise
    .optional()
    .describe("Inclusive, capped by profile budget. 100 paise = ₹1"),
  min_spice: spice.optional(),
  max_spice: spice.optional(),
  max_eta_minutes: minutes.optional(),
};
// Hints for clients, not an enum. Literal unknown cuisines still return no rows.
export const cuisines = [
  "South Indian",
  "Chinese",
  "Biryani",
  "Street Food",
  "Healthy",
  "Desserts",
  "North Indian",
  "Seafood",
];
export const searchInput = z.strictObject({
  city: city
    .optional()
    .describe("Defaults to delivery city. Other cities are browse-only."),
  restaurant_name: label.optional().describe("Exact name, case-insensitive"),
  cuisine: label
    .optional()
    .describe(
      "Exact cuisine category. Available names: " + cuisines.join(", "),
    ),
  min_rating: rating.optional(),
  include_closed: z
    .boolean()
    .optional()
    .describe("Include matching closed restaurants for browsing only"),
  ...dishFilters,
});
export const menuInput = z.strictObject({
  restaurant_id: restaurantId,
  eligible_only: z
    .boolean()
    .optional()
    .describe("Default false. Only eligible dishes are recommendations."),
  ...dishFilters,
});

const restaurant = z.strictObject({
  id: restaurantId,
  name: label,
  city,
  cuisine: label,
  rating,
  price_band: band,
  open_hours: z.string(),
  is_open: z.boolean(),
  travel_minutes: minutes,
  in_delivery_city: z.boolean(),
});
const reason = z.enum([
  "closed",
  "outside_delivery_city",
  "diet",
  "allergen",
  "price",
  "spice",
  "eta",
  "dish_name",
]);
const dish = z.strictObject({
  id: dishId,
  restaurant_id: restaurantId,
  name: label,
  veg_type: vegType,
  jain_friendly: z.boolean(),
  spice_level: spice,
  allergens: z.array(allergen),
  price_paise: paise,
  prep_minutes: minutes,
  rating,
  eta_minutes: minutes,
  eligible: z.boolean(),
  reasons: z.array(reason),
});
export const searchOutput = z.strictObject({
  restaurants: z.array(restaurant.extend({ matching_dish: dish })),
});
export const menuOutput = z.strictObject({
  restaurant,
  dishes: z.array(dish),
});
