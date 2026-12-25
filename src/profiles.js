import { z } from "zod";
import { db } from "./db.js";
import { evalInput, label, lat, lng, toPaise } from "./fields.js";
import { normalizeAllergens, restriction } from "./policy.js";
import { ServiceError } from "./errors.js";

export const evaluation = evalInput.extend({
  allergens: z.array(restriction).max(32),
});
export const realProfile = evaluation.extend({
  address_label: label,
  lat,
  lng,
});
export const profilePatch = realProfile
  .partial()
  .refine((p) => Object.keys(p).length > 0, "Supply at least one field")
  .refine(
    (p) =>
      (p.lat === undefined && p.lng === undefined && p.city === undefined) ||
      (p.lat !== undefined &&
        p.lng !== undefined &&
        p.address_label !== undefined),
    "Supply lat, lng and address_label together when changing coordinates or city",
  );

function storageFields({ budget, allergens, ...fields }) {
  if (budget !== undefined) fields.budget_paise = toPaise(budget);
  if (allergens) fields.allergens = normalizeAllergens(allergens);
  return fields;
}

async function demoPoint(city, store) {
  const points = await store.restaurant.findMany({
    where: { city },
    select: { lat: true, lng: true },
  });
  if (!points.length) throw new ServiceError(503, "Seed the catalogue first");
  // Integer microdegrees keep rounding independent of database row order.
  function mean(key) {
    const sum = points.reduce(
      (total, p) => total + Math.round(p[key] * 1e6),
      0,
    );
    return Math.round(sum / points.length) / 1e6;
  }
  return {
    address_label: "Demo point, " + city,
    lat: mean("lat"),
    lng: mean("lng"),
  };
}

export async function createAccount(profile, credentials, store = db) {
  const fields = storageFields({ budget: 500, ...profile });
  fields.is_demo = !credentials;
  if (fields.is_demo)
    Object.assign(fields, await demoPoint(profile.city, store));
  return store.user.create({
    data: { ...credentials, profile: { create: fields } },
    select: { id: true },
  });
}

export async function currentUser(id) {
  const user = await db.user.findUnique({
    where: { id },
    select: { id: true, email: true, profile: { omit: { revision: true } } },
  });
  if (!user?.profile) throw new ServiceError(401, "Unknown account");
  return user;
}

export function updateProfile(user, patch) {
  const data = storageFields(patch);
  if (patch.lat !== undefined) data.is_demo = false;
  if (user.profile.is_demo && patch.address_label && patch.lat === undefined)
    throw new ServiceError(
      400,
      "Provide coordinates to replace a demo address",
    );
  return db.profile.update({
    where: { user_id: user.id },
    data,
    omit: { revision: true },
  });
}
