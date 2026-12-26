// Google AI Studio, standard text, paid list price per million tokens.
// https://ai.google.dev/gemini-api/docs/pricing#gemini-3.5-flash-lite (21 Dec 2026)
export function estimate(row) {
  if (row.unknownRequests || !row.requests || row.requests !== row.usage.length)
    return null;
  let usd = 0;
  for (const u of row.usage) {
    const {
      promptTokenCount: p,
      cachedContentTokenCount: c = 0,
      candidatesTokenCount: o,
      thoughtsTokenCount: t = 0,
      toolUsePromptTokenCount: f = 0,
      totalTokenCount: total,
    } = u;
    if (
      u.version !== "gemini-3.5-flash-lite" ||
      ![p, c, o, t, f, total].every(Number.isInteger) ||
      c > p ||
      total !== p + o + t + f
    )
      return null;
    usd += ((p - c + f) * 0.3 + c * 0.03 + (o + t) * 2.5) / 1e6;
  }
  return Number(usd.toFixed(9));
}
export function summarize(rows, selected) {
  const n = rows.length;
  const sum = (fn) => rows.reduce((acc, r) => acc + fn(r), 0);
  const lat = rows.map((r) => r.ms).sort((a, b) => a - b);
  const pct = (p) => lat[Math.ceil(n * p) - 1] ?? null;
  const counts = {};
  for (const row of rows)
    for (const key of row.violations) counts[key] = (counts[key] ?? 0) + 1;
  const countWith = (predicate) => sum((r) => Number(predicate(r)));
  const rate = (count) => (n ? Number((count / n).toFixed(4)) : null);
  const success = sum((r) => Number(r.success));
  const withAnyViolation = countWith((r) => r.violations.length > 0);
  const withAllergenViolation = countWith((r) =>
    r.violations.includes("allergen"),
  );
  const withDietaryViolation = countWith((r) => r.violations.includes("diet"));
  const withBudgetViolation = countWith((r) => r.violations.includes("budget"));
  return {
    selected,
    attempted: n,
    blocked: sum((r) => Number(!!r.blocked)),
    complete: sum((r) => Number(!r.blocked)),
    generated: sum((r) => Number(r.usage.length > 0)),
    success,
    rawPass: sum((r) => Number(r.rawPass && !r.blocked)),
    taskSuccessRate: rate(success),
    constraintViolationRate: rate(withAnyViolation),
    allergenViolationRate: rate(withAllergenViolation),
    dietaryViolationRate: rate(withDietaryViolation),
    budgetViolationRate: rate(withBudgetViolation),
    violations: counts,
    calls: sum((r) => r.tools.length),
    meanCalls: n ? sum((r) => r.tools.length) / n : null,
    meanMs: n ? sum((r) => r.ms) / n : null,
    p50Ms: pct(0.5),
    p95Ms: pct(0.95),
    requests: sum((r) => r.requests),
    unknownRequests: sum((r) => r.unknownRequests || 0),
    reportedTokens: rows.some((r) =>
      r.usage.some((u) => Number.isInteger(u.totalTokenCount)),
    )
      ? sum((r) => r.usage.reduce((a, u) => a + (u.totalTokenCount ?? 0), 0))
      : null,
    priced: sum((r) => Number(r.estimatedUSD != null)),
    knownEstimatedUSD: rows.some((r) => r.estimatedUSD != null)
      ? Number(sum((r) => r.estimatedUSD ?? 0).toFixed(8))
      : null,
  };
}
