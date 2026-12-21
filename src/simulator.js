import { db } from "./db.js";
import { config } from "./config.js";
import { transition } from "./orders.js";

const next = {
  PLACED: "ACCEPTED",
  ACCEPTED: "PREPARING",
  PREPARING: "OUT_FOR_DELIVERY",
  OUT_FOR_DELIVERY: "DELIVERED",
};

// SKIP LOCKED lets another worker or cancellation finish its own order first.
export function advanceDue(now = Date.now) {
  const cutoff = new Date(now());
  return db.$transaction(
    async (tx) => {
      const due =
        await tx.$queryRaw`SELECT id,status,next_at,step_ms FROM "Order"
      WHERE next_at <= ${cutoff} ORDER BY next_at,id LIMIT 25 FOR UPDATE SKIP LOCKED`;
      let count = 0;
      for (const row of due) {
        let status = row.status;
        let at = row.next_at;
        while (at && at <= cutoff) {
          status = next[status];
          const following = next[status]
            ? new Date(at.getTime() + row.step_ms)
            : null;
          await transition(tx, row.id, status, at, following);
          at = following;
          count++;
        }
      }
      return count;
    },
    { timeout: 15000 },
  );
}

export function startWorker() {
  let stopped = false,
    timer;
  async function tick() {
    try {
      await advanceDue();
    } catch (error) {
      console.error("Order status tick failed", error.name);
    }
    if (!stopped) timer = setTimeout(tick, config.WORKER_INTERVAL_MS);
  }
  void tick();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
