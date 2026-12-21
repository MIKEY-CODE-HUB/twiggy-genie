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
// Bound incoming requests without timing out a healthy event stream.
server.headersTimeout = 15000;
server.requestTimeout = 30000;
server.keepAliveTimeout = 5000;
let closing = false;
function close() {
  if (closing) return;
  closing = true;
  stopWorker?.();
  const force = setTimeout(() => server.closeAllConnections(), 60000);
  force.unref();
  server.close(async () => {
    clearTimeout(force);
    await db.$disconnect();
  });
}
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, close);
