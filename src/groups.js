import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "./db.js";
import { restaurantId, dishId } from "./fields.js";
import { conflict, notFound } from "./errors.js";
import { priceCart, requireValid } from "./cart.js";
import { savePreview, consumePreview } from "./checkout.js";
import { getMenu } from "./catalogue.js";
import { normalizeAllergens } from "./policy.js";

const id = z.uuid();
export const groupInput = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("create"), restaurant_id: restaurantId }),
  z.strictObject({ type: z.literal("join"), invite: id }),
  z.strictObject({
    type: z.literal("edit"),
    id,
    dish_id: dishId,
    operation: z.enum(["add", "set", "remove"]),
    quantity: z.int().min(1).max(12).optional(),
  }),
  z.strictObject({
    type: z.literal("approve"),
    id,
    confirmation_id: id,
    stage: z.enum(["REVIEW", "HIGH_VALUE"]),
  }),
  ...["preview", "renew", "revoke"].map((type) =>
    z.strictObject({ type: z.literal(type), id }),
  ),
]);
const link = () => ({
  invite: randomUUID(),
  expires_at: new Date(Date.now() + 3600000),
});
const bump = { revision: { increment: 1 } };
const level = ["jain", "veg", "eggetarian", "nonveg"];

export function listGroups(user_id) {
  return db.groupMeal.findMany({
    where: { members: { some: { user_id } } },
    select: { id: true, ordered: true, restaurant: { select: { name: true } } },
    orderBy: { created_at: "desc" },
  });
}

async function stateFor(tx, group, people) {
  const lines = await tx.contribution.findMany({
    where: { group_id: group.id },
    orderBy: [{ user_id: "asc" }, { dish_id: "asc" }],
  });
  const quantities = new Map();
  for (const l of lines)
    quantities.set(l.dish_id, (quantities.get(l.dish_id) ?? 0) + l.quantity);
  const participants = people.map(({ user_id, profile }) => ({
    user_id,
    revision: profile.revision,
    items: lines
      .filter((l) => l.user_id === user_id)
      .map(({ dish_id, quantity }) => ({ dish_id, quantity })),
  }));
  // The four allowed sets are nested. Only aggregate restrictions leave this service.
  const diet =
    level[Math.min(...people.map((m) => level.indexOf(m.profile.diet)))];
  const allergens = normalizeAllergens(
    people.flatMap((m) => m.profile.allergens),
  );
  return {
    group,
    cart: group,
    quantities,
    limits: {},
    participants,
    profile: { ...people[0].profile, diet, allergens },
  };
}

async function edit(tx, group, user_id, input) {
  const { dish_id, operation, quantity } = input;
  if (
    (operation === "set" && !quantity) ||
    (operation === "remove" && quantity)
  )
    conflict("INVALID_QUANTITY", "Set needs a quantity. Remove takes none.");
  const key = { group_id: group.id, user_id, dish_id };
  const where = { group_id_user_id_dish_id: key };
  const prev = await tx.contribution.findUnique({ where });
  if (operation !== "add" && !prev) notFound();
  const units =
    operation === "add" ? (prev?.quantity ?? 0) + (quantity ?? 1) : quantity;
  if (operation === "remove") await tx.contribution.delete({ where });
  else {
    const dish = await tx.dish.findFirst({
      where: { id: dish_id, restaurant_id: group.restaurant_id },
    });
    if (!dish) notFound();
    const current = await tx.contribution.aggregate({
      where: { user_id, group_id: group.id },
      _sum: { quantity: true },
    });
    if ((current._sum.quantity ?? 0) - (prev?.quantity ?? 0) + units > 12)
      conflict(
        "CONTRIBUTION_LIMIT",
        "Each participant can add up to 12 portions.",
      );
    await tx.contribution.upsert({
      where,
      create: { ...key, restaurant_id: group.restaurant_id, quantity: units },
      update: { quantity: units },
    });
  }
}

export function groupAction(user_id, input) {
  return db.$transaction(async (tx) => {
    const { type } = input;
    if (type === "create") {
      const host = await tx.profile.findUniqueOrThrow({ where: { user_id } });
      const restaurant = await tx.restaurant.findFirst({
        where: { id: input.restaurant_id, city: host.city, is_open: true },
      });
      if (!restaurant) notFound();
      return tx.groupMeal.create({
        data: {
          organizer_id: user_id,
          restaurant_id: restaurant.id,
          ...link(),
          members: { create: { user_id, seat: 1 } },
        },
        select: { id: true, invite: true, expires_at: true },
      });
    }
    let group_id = input.id;
    if (type === "join") {
      group_id = (
        await tx.groupMeal.findUnique({ where: { invite: input.invite } })
      )?.id;
      if (!group_id) notFound();
    }
    // Lock group first. Lock participant profiles in deterministic ID order
    // before reading current revision numbers, restrictions or delivery details.
    await tx.$queryRaw`SELECT id FROM "GroupMeal" WHERE id=${group_id}::uuid FOR UPDATE`;
    let group = await tx.groupMeal.findUnique({
      where: { id: group_id },
      include: { members: true, restaurant: { select: { name: true } } },
    });
    if (!group) notFound();
    const host = group.organizer_id === user_id;
    const member = group.members.find((m) => m.user_id === user_id);
    if (type === "join") {
      if (
        input.invite !== group.invite ||
        group.ordered ||
        group.expires_at <= new Date()
      )
        notFound();
      if (member) return { id: group_id };
      if (group.members.length >= 8)
        conflict("GROUP_FULL", "All eight seats are taken.");
      await tx.groupMember.create({
        data: { user_id, group_id, seat: group.members.length + 1 },
      });
    } else if (!member || (!host && !["read", "edit"].includes(type)))
      notFound();
    if (group.ordered) {
      if (type !== "read")
        conflict("GROUP_CLOSED", "This meal was already ordered.");
      const order = await tx.order.findFirstOrThrow({
        where: { preview: { group_id } },
        select: { id: true, status: true },
      });
      return {
        id: group_id,
        host,
        restaurant: group.restaurant.name,
        ordered: true,
        status: order.status,
        ...(host ? { order_id: order.id } : {}),
      };
    }
    if (type === "renew" || type === "revoke")
      return tx.groupMeal.update({
        where: { id: group_id },
        data: type === "renew" ? link() : { invite: null },
        select: { id: true, invite: true, expires_at: true },
      });
    const ids = [...new Set([...group.members.map((m) => m.user_id), user_id])];
    await tx.$queryRaw`SELECT user_id FROM "Profile" WHERE user_id::text IN (${Prisma.join(ids)}) ORDER BY user_id FOR UPDATE`;
    const people = await tx.groupMember.findMany({
      where: { group_id },
      include: { user: { select: { profile: true } } },
      orderBy: { seat: "asc" },
    });
    const participants = people.map(({ user_id, seat, user }) => ({
      user_id,
      seat,
      profile: user.profile,
    }));
    if (type === "edit") await edit(tx, group, user_id, input);
    if (type === "join" || type === "edit")
      group = await tx.groupMeal.update({
        where: { id: group_id },
        data: bump,
      });
    const state = await stateFor(tx, group, participants);
    if (type === "preview") return savePreview(tx, state, user_id);
    if (type === "approve") return consumePreview(tx, state, user_id, input);
    const cart = await priceCart(tx, state);
    if (type !== "read") {
      // A member can always withdraw a contribution from a now-invalid cart.
      if (input.operation !== "remove") requireValid(cart);
      return { id: group_id };
    }
    const { restaurant, dishes } = await getMenu(
      state.profile,
      {
        restaurant_id: group.restaurant_id,
        eligible_only: true,
        max_price_paise: Math.max(
          0,
          state.profile.budget_paise - cart.total_paise,
        ),
      },
      tx,
    );
    return {
      id: group_id,
      host,
      restaurant: restaurant.name,
      ordered: false,
      seat: member.seat,
      cart,
      members: state.participants.map((p, i) => ({
        seat: people[i].seat,
        items: p.items,
      })),
      menu: dishes.map(({ id, name, price_paise, spice_level, allergens }) => ({
        id,
        name,
        price_paise,
        spice_level,
        allergens,
      })),
      ...(host ? { invite: group.invite, expires_at: group.expires_at } : {}),
    };
  });
}
