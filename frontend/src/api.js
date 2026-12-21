export const money = (value) =>
  "₹" + (value / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const human = (value) => value?.replaceAll("_", " ");
export async function api(path, body, method = body ? "POST" : "GET") {
  const response = await fetch("/api/" + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(data.error ?? "Request failed"), {
      code: data.code,
      status: response.status,
    });
  return data;
}
export async function turn(id, body, receive) {
  const response = await fetch("/api/conversations/" + id + "/turns", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json();
    throw new Error(data.error ?? "Request failed");
  }
  let buffer = "",
    finished = false;
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = (buffer + value).split("\n");
    buffer = lines.pop();
    for (const line of lines.filter(Boolean)) {
      const { event, data } = JSON.parse(line);
      if (["turn_failed", "turn_completed", "duplicate"].includes(event))
        finished = true;
      receive(event, data);
    }
  }
  if (!finished)
    throw new Error(
      "Connection interrupted. Check your cart and orders before trying again.",
    );
}
