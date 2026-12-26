import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { allowsDiet } from "../../shared/diet.js";
import { requirements } from "./score.js";

const restaurants = JSON.parse(
  readFileSync("data/official/restaurants.json", "utf8"),
);
const restMap = new Map(restaurants.map((r) => [r.id, r]));
const dishes = JSON.parse(readFileSync("data/official/dishes.json", "utf8"));
const intents = JSON.parse(readFileSync("data/official/intents.json", "utf8"));

const IMPOSSIBLE_IDS = [5, 6, 15, 20, 29, 34];

const proofs = IMPOSSIBLE_IDS.map((id) => {
  const intent = intents.find((t) => t.id === id);
  const need = requirements(intent);
  const cityRestaurants = restaurants.filter(
    (r) => r.city === intent.profile.city,
  );
  const openCityRestaurants = cityRestaurants.filter((r) => r.is_open);

  const matchingRestaurants = restaurants.filter(
    (r) =>
      (!need.restaurant || r.name === need.restaurant) &&
      (!need.cuisine || r.cuisine === need.cuisine) &&
      (need.restaurant ? true : r.city === intent.profile.city),
  );
  const matchingOpenRestaurants = matchingRestaurants.filter((r) => r.is_open);

  const anyDishMatches = dishes.filter((d) => {
    const r = restMap.get(d.restaurant_id);
    if (!r) return false;
    if (need.restaurant && r.name !== need.restaurant) return false;
    if (!need.restaurant && r.city !== intent.profile.city) return false;
    if (need.cuisine && r.cuisine !== need.cuisine) return false;
    if (need.dish && !d.name.toLowerCase().includes(need.dish)) return false;
    return true;
  });

  const safeDishMatchesIgnoringPrice = anyDishMatches.filter(
    (d) =>
      restMap.get(d.restaurant_id)?.is_open &&
      allowsDiet(d, intent.profile.diet) &&
      !intent.profile.allergens.some((a) => d.allergens.includes(a)),
  );

  let conflictReason;
  if (need.restaurant && matchingRestaurants.length === 0)
    conflictReason = `Restaurant "${need.restaurant}" does not exist in dataset (R007 is "Dosa Junction 7").`;
  else if (need.cuisine && matchingRestaurants.length === 0)
    conflictReason = `City "${intent.profile.city}" has 0 restaurants with cuisine "${need.cuisine}".`;
  else if (need.dish && anyDishMatches.length === 0)
    conflictReason = `City "${intent.profile.city}" has 0 dishes matching "${need.dish}" (open or closed, any diet/price).`;
  else conflictReason = "Zero safe eligible witnesses satisfy constraints.";

  return {
    intent_id: id,
    text: intent.text,
    profile: intent.profile,
    parsed_constraints: {
      quantity: need.quantity,
      dish: need.dish ?? null,
      cuisine: need.cuisine ?? null,
      restaurant: need.restaurant ?? null,
      effective_ceiling_paise: need.ceiling,
    },
    dataset_counts: {
      city_restaurants: cityRestaurants.length,
      city_open_restaurants: openCityRestaurants.length,
      matching_restaurants: matchingRestaurants.length,
      matching_open_restaurants: matchingOpenRestaurants.length,
      total_matching_dishes_any_status: anyDishMatches.length,
      safe_dishes_ignoring_price: safeDishMatchesIgnoringPrice.length,
    },
    provably_impossible: safeDishMatchesIgnoringPrice.length === 0,
    conflict_reason: conflictReason,
  };
});

const output = {
  dataset: "data/official (twiggy_genie_v1)",
  verified_on: new Date().toISOString(),
  total_official_intents: intents.length,
  impossible_case_count: proofs.length,
  solvable_intent_count: intents.length - proofs.length,
  all_provably_impossible: proofs.every((p) => p.provably_impossible),
  cases: proofs,
};

mkdirSync("docs/eval", { recursive: true });
writeFileSync(
  "docs/eval/IMPOSSIBLE_CASES_PROOF.json",
  JSON.stringify(output, null, 2) + "\n",
);
console.log(JSON.stringify(output, null, 2));
if (!output.all_provably_impossible) process.exit(1);
