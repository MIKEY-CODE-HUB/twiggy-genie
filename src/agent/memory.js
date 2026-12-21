import { db } from "../db.js";

// A unique most frequent dish on at least two delivered orders.
export async function memory(user_id) {
  const rows = await db.order.findMany({
    where: { user_id, status: "DELIVERED", preview: { group_id: null } },
    orderBy: { created_at: "desc" },
    select: {
      restaurant_id: true,
      items: { select: { dish_id: true, name: true } },
    },
  });
  const frequency = new Map();
  for (const order of rows)
    for (const dish of order.items) {
      const entry = frequency.get(dish.dish_id) ?? {
        ...dish,
        restaurant_id: order.restaurant_id,
        count: 0,
      };
      entry.count++;
      frequency.set(dish.dish_id, entry);
    }
  const [first, second] = [...frequency.values()].sort(
    (a, b) => b.count - a.count,
  );
  return first?.count >= 2 && first.count !== second?.count ? first : null;
}
