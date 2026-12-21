import { createApp } from "./app.js";
import { config } from "./config.js";
import { db } from "./db.js";
import { startWorker } from "./simulator.js";

await db.$connect();
let stopWorker;
const server = createApp().listen(config.PORT, config.HOST, (error) => {
  if (error) throw error;
  stopWorker = startWorker();
  console.log("Twiggy Genie listening on", config.HOST, config.PORT);
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    stopWorker?.();
    server.close(() => db.$disconnect());
    server.closeAllConnections();
  });
}
