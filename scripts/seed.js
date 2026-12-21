import { db } from "../src/db.js";
import { toPaise } from "../src/fields.js";
import { validateDataset } from "./dataset.js";

try {
  const { restaurants, dishes } = validateDataset();
  await db.$transaction(
    async (tx) => {
      for (const row of restaurants) {
        await tx.restaurant.upsert({
          where: { id: row.id },
          create: row,
          update: row,
        });
      }
      for (const { price, ...fields } of dishes) {
        const row = { ...fields, price_paise: toPaise(price) };
        await tx.dish.upsert({
          where: { id: row.id },
          create: row,
          update: row,
        });
      }
      const restaurantCount = await tx.restaurant.count();
      const dishCount = await tx.dish.count();
      if (restaurantCount !== restaurants.length || dishCount !== dishes.length)
        throw new Error(
          "Unexpected extra catalogue records. Check DATABASE_URL.",
        );
    },
    { timeout: 120_000 },
  );
  console.log("Committed 120 restaurants and 3000 dishes.");
} finally {
  await db.$disconnect();
}
