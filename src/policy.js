import { allowsDiet } from "../shared/diet.js";
import { z } from "zod";
import { allergen } from "./fields.js";

const aliases = {
  milk: "dairy",
  eggs: "egg",
  peanuts: "peanut",
  groundnut: "peanut",
  soya: "soy",
  "tree nut": "tree_nut",
  "tree nuts": "tree_nut",
  "tree-nut": "tree_nut",
  tree_nuts: "tree_nut",
};
export const restriction = z.enum([
  ...allergen.options,
  ...Object.keys(aliases),
]);

export function normalizeAllergens(values) {
  const canonical = values.map((value) => {
    restriction.parse(value);
    return aliases[value] ?? value;
  });
  return [...new Set(canonical)];
}

/** Compile once per request. Both diets must pass and either allergy list can veto. */
export function dietaryPolicy(profile, query = {}) {
  const blocked = new Set(
    normalizeAllergens([...profile.allergens, ...(query.allergens ?? [])]),
  );
  return (dish) => {
    const reasons = [];
    if (
      !allowsDiet(dish, profile.diet) ||
      (query.diet && !allowsDiet(dish, query.diet))
    )
      reasons.push("diet");
    if (dish.allergens.some((value) => blocked.has(value)))
      reasons.push("allergen");
    return reasons;
  };
}
