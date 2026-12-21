import { z } from "zod";

export const city = z.enum([
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
]);
export const diet = z.enum(["veg", "jain", "eggetarian", "nonveg"]);
export const allergen = z.enum([
  "dairy",
  "egg",
  "gluten",
  "peanut",
  "shellfish",
  "soy",
  "tree_nut",
]);
export const vegType = z.enum(["veg", "egg", "nonveg"]);
export const lat = z.number().min(-90).max(90);
export const lng = z.number().min(-180).max(180);
export const rating = z.number().min(0).max(5);
export const spice = z.int().min(0).max(5);
export const band = z.int().min(1).max(4);
export const restaurantId = z.string().regex(/^R[0-9]{3}$/);
export const dishId = z.string().regex(/^D[0-9]{4}$/);
export const label = z.string().trim().min(1).max(200);
export const rupees = z.int().min(0).max(21_474_836); // fits a PostgreSQL Int after conversion
export const toPaise = (amount) => rupees.parse(amount) * 100;
export const evalInput = z.strictObject({
  city,
  diet,
  allergens: z.array(allergen).max(32),
  budget: rupees.optional(),
});
