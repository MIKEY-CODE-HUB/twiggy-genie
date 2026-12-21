import { authenticate } from "./auth.js";
import { trackOrder } from "./orders.js";

// Each connection gets an immediate, complete snapshot, including missed events.
// Timers here only observe PostgreSQL. They never advance an order.
export async function streamOrder(req, res) {
  const read = () => trackOrder(req.user.id, req.params);
  let snapshot = await read();
  let last, timer;
  res.set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
  res.once("close", () => clearTimeout(timer));
  function emit() {
    if (res.destroyed || res.writableEnded) return;
    if (last !== snapshot.status) {
      last = snapshot.status;
      res.write(
        "event: order\nid: " +
          last +
          "\ndata: " +
          JSON.stringify(snapshot) +
          "\n\n",
      );
    } else res.write(": heartbeat\n\n");
    if (["DELIVERED", "CANCELLED"].includes(last)) return res.end();
    timer = setTimeout(async () => {
      try {
        await authenticate(req.get("authorization"));
        snapshot = await read();
        emit();
      } catch {
        res.end();
      }
    }, 1000);
  }
  emit();
}
