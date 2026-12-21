import { createApp } from "./app.js";
import { config } from "./config.js";
import { db } from "./db.js";

await db.$connect();
const server = createApp().listen(config.PORT, "127.0.0.1", (error) => {
  if (error) throw error;
  console.log("Twiggy Genie listening on http://127.0.0.1:" + config.PORT);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => server.close(() => db.$disconnect()));
}
