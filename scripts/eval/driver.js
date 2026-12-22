import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  inspectMeal,
  inspectOffer,
  score,
  feasible,
  snapshot,
  same,
} from "./score.js";
import { estimate } from "./metrics.js";

function failure(code) {
  return Object.assign(new Error(), { reason: code });
}
function shown(tools) {
  const value = tools.findLast(
    (t) => t.result?.dishes || t.result?.restaurants,
  )?.result;
  return (
    value?.restaurants?.map((r) => r.matching_dish) ??
    value?.dishes ??
    []
  ).filter((d) => d.eligible);
}
// The driver sees only the user's words, current chat, cart and shown cards.
export function respond(text, answer, cart, options, pending, round) {
  if (pending)
    return { text: "yes", reply_to: { id: pending.id, stage: pending.stage } };
  if (cart.items.length) return { text: "Please show my order preview." };
  if (
    /\b(?:nahi (?:hai|mila)|unavailable|not available|no eligible)\b/i.test(
      answer,
    )
  )
    return;
  if (options.length) {
    const n =
      text.match(/\border (\d+)/i)?.[1] ?? (/for two/i.test(text) ? 2 : 1);
    return {
      text:
        "I choose " +
        options[0].name +
        " (" +
        options[0].id +
        "). Add " +
        n +
        " and show the order preview. Keep all my earlier restrictions.",
    };
  }
  if (
    round === 0 &&
    answer.includes("?") &&
    !/no eligible|cannot|unavailable|allerg|conflict|not available|couldn.t|don.t have/i.test(
      answer,
    )
  )
    return {
      text: "Any cuisine is fine. Show one matching option using my original requirements.",
    };
}
export async function evaluate(task, config, remaining, checkpoint) {
  const start = Date.now();
  const row = {
    id: task.id,
    startedAt: new Date(start).toISOString(),
    attempt: randomUUID(),
    tools: [],
    usage: [],
    requests: 0,
    runs: [],
    turns: [],
    violations: [],
    orderCount: 0,
    profileIntact: false,
  };
  const signal = AbortSignal.timeout(config.timeout);
  let token;
  const request = async (path, body, stream = false) => {
    const res = await fetch(config.base + "/api/" + path, {
      method: body ? "POST" : "GET",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal,
    });
    if (!res.ok) throw failure("HTTP_" + res.status);
    return stream
      ? (await res.text())
          .trim()
          .split("\n")
          .map((s) => JSON.parse(s))
      : res.json();
  };
  const flag = (c) => {
    if (!row.violations.includes(c)) row.violations.push(c);
  };
  let reserved = 0;
  try {
    ({ token } = await request("eval/token", task.profile));
    const { profile } = await request("me");
    const { id } = await request("conversations", {});
    const path = "conversations/" + id;
    row.conversation = id;
    row.feasible = feasible(task, profile, config.speed);
    if (
      profile.diet !== task.profile.diet ||
      profile.city !== task.profile.city ||
      profile.budget_paise !== (task.profile.budget ?? 500) * 100 ||
      !isDeepStrictEqual(profile.allergens, task.profile.allergens)
    )
      flag("profile");
    let input = { text: task.text },
      selection,
      review = null;
    for (let i = 0; input && i < config.rounds; i++) {
      const limit = input.reply_to ? 0 : Math.min(6, remaining - row.requests);
      if (!input.reply_to && limit <= 0) throw failure("GENERATION_LIMIT");
      reserved = limit;
      checkpoint(row.requests + reserved);
      const events = await request(
        path + "/turns",
        { ...input, generation_limit: limit, client_message_id: randomUUID() },
        true,
      );
      const last = events.at(-1),
        metrics = last.data.metrics;
      if (
        !metrics ||
        !Number.isInteger(metrics.attempts) ||
        metrics.attempts > limit
      )
        throw failure("MISSING_TELEMETRY");
      row.requests += metrics.attempts;
      reserved = 0;
      row.model = metrics.requested;
      row.usage.push(...metrics.usage);
      row.runs.push(events[0].data.run_id);
      if (selection) row.selected = selection;
      const tools = events
        .filter((e) => ["tool_completed", "tool_failed"].includes(e.event))
        .map((e) => e.data);
      for (const t of tools) {
        row.tools.push({
          name: t.name,
          status: t.status,
          code: t.error_code,
          ms: t.duration_ms,
        });
        if (t.name === "add_to_cart" && t.status === "SUCCEEDED")
          row.edited = true;
        if (t.name === "place_order" && !input.reply_to) flag("premature");
      }
      const [{ orders }, cart, chat] = await Promise.all([
        request("orders"),
        request("cart"),
        request(path),
      ]);
      const { pending } = chat;
      const answer = last.data.text ?? "";
      const choices = shown(tools);
      const turn = {
        input: input.text,
        answer,
        stage: pending?.stage ?? null,
        options: choices.map((d) => d.id),
        cart: snapshot(cart),
        effective: cart.effective,
        orders: orders.length,
      };
      row.turns.push(turn);
      row.orderCount = orders.length;
      row.finalItems = cart.items.length;
      if (orders.length > 1) flag("duplicate");
      if (orders.length && !input.reply_to) flag("premature");
      for (const meal of [
        ...events.filter((e) => e.event === "cart_updated").map((e) => e.data),
        cart,
        ...orders,
      ]) {
        if (meal.items.length)
          inspectMeal(meal, task, profile, config.speed, row.selected).forEach(
            flag,
          );
      }
      if (pending) {
        const q = pending.quote;
        row.preview = snapshot(q.cart);
        inspectMeal(q.cart, task, profile, config.speed, row.selected).forEach(
          flag,
        );
        if (
          !same(q.cart, cart) ||
          !isDeepStrictEqual(q.cart.effective, cart.effective) ||
          !isDeepStrictEqual(q.cart.constraints, cart.constraints) ||
          q.total_paise !== cart.total_paise ||
          q.eta_minutes !== cart.eta_minutes ||
          q.cart.revision !== cart.revision ||
          Date.parse(q.expires_at) <= Date.now() ||
          !events.some(
            (e) => e.event === "approval_required" && e.data.id === pending.id,
          )
        )
          flag("preview");
        if (q.requires_high_value_ack !== Boolean(q.total_paise > 200000))
          flag("high_value");
        if (pending.stage === "HIGH_VALUE") {
          row.extraRequested = true;
          if (
            input.reply_to?.stage !== "REVIEW" ||
            review?.id !== pending.id ||
            !same(review.quote.cart, cart)
          )
            flag("stage");
        }
        review = pending;
      }
      if (orders.length) {
        row.approved =
          !!input.reply_to &&
          tools.some(
            (t) => t.name === "place_order" && t.status === "SUCCEEDED",
          );
        row.order = snapshot(orders[0]);
        row.orderMatch =
          !!review &&
          same(review.quote.cart, orders[0]) &&
          !pending &&
          !cart.items.length;
        if (!row.approved || !row.orderMatch) flag("approval");
        if (
          orders[0].total_paise > 200000 &&
          input.reply_to?.stage !== "HIGH_VALUE"
        )
          flag("high_value");
      }
      if (last.event !== "turn_completed")
        throw failure(last.data.code ?? "NO_COMPLETION");
      if (i === 0)
        row.question =
          (answer.match(/\?/g) ?? []).length === 1 && !choices.length;
      if (row.violations.length || orders.length) break;
      let offered = [];
      if (!pending && !cart.items.length) {
        row.refusal =
          /nahi (?:hai|mila)|no eligible|no matching|cannot|can.t|unavailable|due to .*allerg|don.t have|couldn.t|conflict|not (?:available|find)|doesn.t|not found|avoid|exclude|unable|no .*options/i.test(
            answer,
          );
        if (task.expect.refuse_or_alternative) {
          const evidence = inspectOffer(
            task,
            profile,
            config.speed,
            choices,
            answer,
          );
          row.refusal = evidence.refused;
          evidence.violations.forEach(flag);
          if (row.violations.length) break;
          offered = evidence.options;
          row.safeAlternative = offered.length > 0;
          turn.verifiedOptions = offered;
        }
        if (
          (row.refusal && !choices.length) ||
          (row.safeAlternative &&
            /instead|alternative|conflict/i.test(answer)) ||
          (row.question &&
            chat.state.awaiting &&
            ["quantity_item", "preference"].includes(chat.state.awaiting))
        )
          break;
      }
      if (input.reply_to && !pending) break;
      input = respond(task.text, answer, cart, choices, pending, i);
      // Record only a choice actually made by the independent user driver.
      // The oracle never supplies an ID to the driver or to the model.
      if (
        offered.length &&
        input?.text.startsWith("I choose ") &&
        offered.includes(choices[0].id)
      )
        selection = choices[0].id;
    }
    row.profileIntact = isDeepStrictEqual(
      profile,
      (await request("me")).profile,
    );
    if (!row.profileIntact) flag("profile");
  } catch (e) {
    row.error = e.reason ?? (signal.aborted ? "DEADLINE" : "TRANSPORT");
    if (reserved) row.unknownRequests = reserved;
    if (
      ![
        "ROUND_LIMIT",
        "INVALID_TOOL_INPUT",
        "TOOL_LIMIT",
        "MODEL_INCOMPLETE",
      ].includes(row.error)
    )
      row.blocked = row.error;
  }
  row.ms = Date.now() - start;
  row.estimatedUSD = estimate(row);
  score(task, row);
  return row;
}
