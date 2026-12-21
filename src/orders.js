import { db } from "./db.js";
import { orderOutput } from "./commerce-schemas.js";
import { conflict, notFound } from "./errors.js";

const include = {
  items: { orderBy: { dish_id: "asc" }, omit: { order_id: true } },
  events: { orderBy: { status: "asc" }, omit: { order_id: true } },
};

function present(row) {
  if (!row) notFound();
  const {
    id,
    restaurant_id,
    restaurant_name,
    items,
    status,
    total_paise,
    eta_minutes,
    delivery,
    created_at,
    events,
  } = row;
  return orderOutput.parse({
    order_id: id,
    restaurant_id,
    restaurant_name,
    items,
    status,
    total_paise,
    eta_minutes,
    delivery,
    created_at: created_at.toISOString(),
    events: events.map((e) => ({
      status: e.status,
      occurred_at: e.occurred_at.toISOString(),
    })),
  });
}

export async function readOrder(tx, user_id, id) {
  return present(await tx.order.findFirst({ where: { id, user_id }, include }));
}

export function trackOrder(userId, { order_id }) {
  return db.$transaction((tx) => readOrder(tx, userId, order_id), {
    isolationLevel: "RepeatableRead",
  });
}

export function orderHistory(user_id) {
  return db.$transaction(
    async (tx) => {
      const rows = await tx.order.findMany({
        where: { user_id },
        include,
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
      });
      return { orders: rows.map(present) };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

export function cancelOrder(userId, { order_id }, now = Date.now) {
  return db.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw`SELECT status FROM "Order"
      WHERE id=${order_id}::uuid AND user_id=${userId}::uuid FOR UPDATE`;
    if (!row) notFound();
    if (row.status === "CANCELLED") return readOrder(tx, userId, order_id);
    if (!["PLACED", "ACCEPTED"].includes(row.status))
      conflict(
        "CANCELLATION_CLOSED",
        "Cancellation ends when preparation starts",
      );
    await transition(tx, order_id, "CANCELLED", new Date(now()), null);
    return readOrder(tx, userId, order_id);
  });
}

// Callers hold the order row lock. The DB also enforces legal edges and one event per status.
export async function transition(tx, id, status, occurred_at, next_at) {
  await tx.order.update({
    where: { id },
    data: { status, next_at, events: { create: { status, occurred_at } } },
  });
}
