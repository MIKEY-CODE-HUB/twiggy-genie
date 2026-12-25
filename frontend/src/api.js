import { demo, sessionOptions } from "./demo-session.js";
export const money = (value) =>
  "₹" + (value / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const human = (value) => value?.replaceAll("_", " ");
export async function api(path, body, method = body ? "POST" : "GET") {
  const response = await fetch(
    "/api/" + path,
    sessionOptions({
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    }),
  );
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(data.error ?? "Request failed"), {
      code: data.code,
      status: response.status,
    });
  return data;
}
export async function turn(id, body, receive) {
  const response = await fetch(
    "/api/conversations/" + id + "/turns",
    sessionOptions({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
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

// Bootstrap only a new synthetic identity through the existing public contract.
export async function startDemo() {
  const response = await fetch("/api/eval/token", {
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      city: "Bengaluru",
      diet: "veg",
      allergens: ["peanut"],
      budget: 1200,
    }),
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || "Demo unavailable. Try again.");
  demo.set(result.token);
  try {
    return await api("me");
  } catch (error) {
    demo.clear();
    throw error;
  }
}
export async function endSession() {
  if (demo.token()) demo.clear();
  else {
    await api("browser/logout", {});
    sessionStorage.removeItem("twiggy_chat");
  }
}

// Selecting account login leaves any expired tab demo before accepting cookies.
export async function startAccountSession(credentials, signup = false) {
  demo.clear();
  await api("browser/" + (signup ? "signup" : "login"), credentials);
  return api("me");
}
