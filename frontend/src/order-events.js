import { demo, sessionOptions } from "./demo-session.js";

// Read real server events, including JSON and UTF-8 split across network chunks.
export async function readOrderEvents(body, receive, signal) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done || signal?.aborted) return;
      buffer += value;
      for (;;) {
        const boundary = /\r?\n\r?\n/.exec(buffer);
        if (!boundary) break;
        const block = buffer.slice(0, boundary.index);
        buffer = buffer.slice(boundary.index + boundary[0].length);
        const lines = block.split(/\r?\n/);
        if (!lines.includes("event: order")) continue;
        const data = lines
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart())
          .join("\n");
        if (data && receive(JSON.parse(data)) === false) return;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
export function watchOrder(id, update, connection) {
  const path = "/api/orders/" + encodeURIComponent(id) + "/events";
  const token = demo.token();
  const terminal = (order) => ["DELIVERED", "CANCELLED"].includes(order.status);
  if (!token) {
    const stream = new EventSource(path);
    stream.onerror = () => connection(true);
    stream.addEventListener("order", (event) => {
      const order = JSON.parse(event.data);
      connection(false);
      update(order);
      if (terminal(order)) stream.close();
    });
    return () => stream.close();
  }
  // EventSource cannot carry Authorization. Fetch preserves tab isolation and
  // never falls back to an unrelated account cookie, even on an expired token.
  const controller = new AbortController();
  let timer,
    finished = false;
  async function connect() {
    try {
      const response = await fetch(
        path,
        sessionOptions(
          {
            signal: controller.signal,
            headers: { Accept: "text/event-stream" },
          },
          token,
        ),
      );
      if (!response.ok) {
        if ([401, 403, 404].includes(response.status)) finished = true;
        throw new Error("Order stream unavailable");
      }
      if (
        !response.headers.get("content-type")?.startsWith("text/event-stream")
      )
        throw new Error("Invalid order stream");
      await readOrderEvents(
        response.body,
        (order) => {
          if (controller.signal.aborted) return false;
          connection(false);
          update(order);
          finished = terminal(order);
          return !finished;
        },
        controller.signal,
      );
    } catch {
      if (!controller.signal.aborted) connection(true);
    }
    if (!finished && !controller.signal.aborted)
      timer = setTimeout(connect, 1000);
  }
  connect();
  return () => {
    controller.abort();
    clearTimeout(timer);
  };
}
