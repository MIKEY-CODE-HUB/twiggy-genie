// Test fixture only. No application module imports this adapter.
export const fn = (name, args = {}, id = "call_" + name) => ({
  functionCall: { id, name, args },
  thoughtSignature: "opaque-test-signature",
});
export function scripted(...rounds) {
  const seen = [];
  return {
    name: "test-only",
    seen,
    async generate(request) {
      seen.push(
        structuredClone({ contents: request.contents, tools: request.tools }),
      );
      const reply = rounds.shift();
      if (!reply) throw new Error("Script exhausted");
      if (typeof reply === "function") return reply(request);
      if (typeof reply === "string") {
        request.onText(reply);
        return { parts: [{ text: reply }], usage: { totalTokenCount: 12 } };
      }
      return { parts: Array.isArray(reply) ? reply : [reply] };
    },
  };
}
