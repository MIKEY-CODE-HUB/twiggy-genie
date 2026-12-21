import { validateDataset } from "./dataset.js";

const { restaurants, dishes, intents } = validateDataset();
console.log(
  "Original ID ranges, 25 dishes each and typed CSV/JSON parity verified",
  {
    restaurants: restaurants.length,
    dishes: dishes.length,
    intents: intents.length,
    zeroSpice: dishes.filter((d) => d.spice_level === 0).length,
    closed: restaurants.filter((r) => !r.is_open).length,
    overnight: restaurants.filter((r) => r.open_hours === "18:00-02:00").length,
  },
);
