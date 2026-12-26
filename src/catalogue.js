import { db } from "./db.js";
import { config } from "./config.js";
import { dietaryPolicy } from "./policy.js";
import { ServiceError } from "./errors.js";
import { sanitizeUntrustedText } from "./sanitize.js";
import { searchOutput, menuOutput } from "./catalogue-schemas.js";

export function haversineKm(from, to) {
  const rad = (degrees) => (degrees * Math.PI) / 180;
  const a =
    Math.sin(rad(to.lat - from.lat) / 2) ** 2 +
    Math.cos(rad(from.lat)) *
      Math.cos(rad(to.lat)) *
      Math.sin(rad(to.lng - from.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function travelMinutes(from, to, kmph) {
  return Math.ceil((haversineKm(from, to) * 60) / kmph);
}

/**
 * Project an allowlist as one layer of defense-in-depth alongside text
 * sanitization, untrusted-data framing in the planner, and post-model policy
 * vetoes in cart/checkout services.
 */
function summary(row, profile) {
  const { id, name, city, cuisine, rating, price_band, open_hours, is_open } =
    row;
  return {
    id,
    name: sanitizeUntrustedText(name),
    city,
    cuisine: sanitizeUntrustedText(cuisine),
    rating,
    price_band,
    open_hours,
    is_open,
    travel_minutes: travelMinutes(row, profile, config.TRAVEL_KMPH),
    in_delivery_city: profile.city === city,
  };
}

const browseReasons = new Set(["closed", "outside_delivery_city"]);

export function evaluator(profile, query) {
  const { min_spice = 0, max_spice = 5, max_eta_minutes = Infinity } = query;
  if (min_spice > max_spice)
    throw new ServiceError(400, "min_spice exceeds max_spice");
  const assessDiet = dietaryPolicy(profile, query);
  const ceiling = Math.min(
    profile.budget_paise,
    query.max_price_paise ?? Infinity,
  );
  return (restaurant, dish) => {
    const reasons = assessDiet(dish);
    const eta_minutes = dish.prep_minutes + restaurant.travel_minutes;
    if (dish.price_paise > ceiling) reasons.push("price");
    if (dish.spice_level < min_spice || dish.spice_level > max_spice)
      reasons.push("spice");
    if (eta_minutes > max_eta_minutes) reasons.push("eta");
    if (
      query.dish_name &&
      !dish.name.toLowerCase().includes(query.dish_name.toLowerCase())
    )
      reasons.push("dish_name");
    if (!restaurant.is_open) reasons.push("closed");
    if (!restaurant.in_delivery_city) reasons.push("outside_delivery_city");
    return {
      ...dish,
      name: sanitizeUntrustedText(dish.name),
      eta_minutes,
      eligible: reasons.length === 0,
      reasons,
    };
  };
}

// A single dish must witness all dish constraints, including price and ETA.
export function restaurantMatch(row, profile, assess) {
  const restaurant = summary(row, profile);
  for (const dish of row.dishes) {
    const candidate = assess(restaurant, dish);
    if (candidate.reasons.every((reason) => browseReasons.has(reason)))
      return { ...restaurant, matching_dish: candidate };
  }
  return null;
}

export async function searchRestaurants(profile, query) {
  const assess = evaluator(profile, query);
  const where = { city: query.city ?? profile.city };
  if (!query.include_closed) where.is_open = true;
  if (query.min_rating !== undefined) where.rating = { gte: query.min_rating };
  const rows = await db.restaurant.findMany({
    where,
    omit: { description: true },
    orderBy: [{ rating: "desc" }, { id: "asc" }],
    include: { dishes: { orderBy: [{ price_paise: "asc" }, { id: "asc" }] } },
  });
  // Literal comparisons avoid interpreting % and _ in a name as SQL wildcards.
  const restaurants = rows
    .filter(
      (row) =>
        !query.cuisine ||
        row.cuisine.toLowerCase() === query.cuisine.toLowerCase(),
    )
    .filter(
      (row) =>
        !query.restaurant_name ||
        row.name.toLowerCase() === query.restaurant_name.toLowerCase(),
    )
    .map((row) => restaurantMatch(row, profile, assess))
    .filter(Boolean);
  return searchOutput.parse({ restaurants });
}

export async function getMenu(profile, query, client = db) {
  const assess = evaluator(profile, query);
  const row = await client.restaurant.findUnique({
    where: { id: query.restaurant_id },
    omit: { description: true },
    include: { dishes: { orderBy: { id: "asc" } } },
  });
  if (!row) throw new ServiceError(404, "Restaurant not found");
  const restaurant = summary(row, profile);
  const dishes = row.dishes
    .map((d) => assess(restaurant, d))
    .filter((d) => !query.eligible_only || d.eligible);
  return menuOutput.parse({ restaurant, dishes });
}
