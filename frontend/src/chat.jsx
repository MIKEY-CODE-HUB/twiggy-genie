import { moment } from "../../shared/moments.js";
import { Voice } from "./voice.jsx";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ChevronDown,
  Clock3,
  LoaderCircle,
  Search,
  Sparkles,
  Utensils,
  WifiOff,
} from "lucide-react";
import { Feast, Plate } from "./art.jsx";
import { human, money } from "./api.js";
import { Matches, Review, Timeline } from "./commerce.jsx";

const tools = {
  view_cart: "Checked cart",
  search_restaurants: "Searched restaurants",
  get_menu: "Read menu",
  add_to_cart: "Edited cart",
  preview_order: "Prepared review",
  place_order: "Placed order",
  track_order: "Checked order",
  cancel_order: "Cancelled order",
};
function outcome(tool) {
  const r = tool.result;
  if (!r) return human(tool.error_code ?? tool.status);
  if (r.restaurants) return r.restaurants.length + " restaurants";
  if (r.dishes) return r.dishes.length + " dishes";
  if (r.status) return human(r.status);
  return money(r.total_paise);
}
function Activity({ calls }) {
  if (!calls.length) return null;
  const last = calls.at(-1);
  const running = last.status === "STARTED";
  const hasError = calls.some((t) => t.error_code);
  return (
    <details className="activity">
      <summary>
        {running ? <LoaderCircle className="spin" /> : <Utensils />}
        {running
          ? "Using " + human(last.name)
          : hasError
            ? "Action needs attention"
            : tools[last.name]}{" "}
        · {calls.length} {calls.length === 1 ? "step" : "steps"}
        <ChevronDown />
      </summary>
      {calls.map((t) => (
        <div className="tool" key={t.id}>
          <div className="row between">
            <b>{t.status === "SUCCEEDED" ? tools[t.name] : human(t.name)}</b>
            <small>
              {t.duration_ms != null ? t.duration_ms + " ms" : "Pending"}
            </small>
          </div>
          <code>
            {t.name} {JSON.stringify(t.args)}
          </code>
          <span>
            {human(t.status)} · {outcome(t)}
          </span>
        </div>
      ))}
    </details>
  );
}

function Welcome({ usual, send, busy, profile, available, ask }) {
  return (
    <section className="welcome">
      <div className="greeting">
        <div>
          <div className="eyebrow">
            <Sparkles size={15} />
            Twiggy Genie
          </div>
          <h1>
            What are you
            <br />
            <em>craving today?</em>
          </h1>
          <p>
            {available
              ? "Tell me in English or Hinglish. I’ll check your preferences, prices and delivery time."
              : "Browse restaurants and build a meal that fits your preferences."}
          </p>
        </div>
        <Feast />
      </div>
      {usual && (
        <button
          className="usual row"
          disabled={busy}
          onClick={() => send({ type: "usual" })}
        >
          <Clock3 size={16} />
          Check my usual · {usual.name} ({usual.count} delivered orders)
        </button>
      )}
      <button
        className="usual row"
        disabled={busy}
        onClick={() => send({ type: "moment" })}
      >
        <Clock3 size={16} />
        {moment().label} picks · India time
      </button>
      <h4>Explore cuisines</h4>
      <div className="cuisines">
        {["South Indian", "North Indian", "Healthy", "Desserts"].map(
          (cuisine) => (
            <button
              key={cuisine}
              disabled={busy}
              onClick={() => send({ type: "browse", query: { cuisine } })}
            >
              <Plate name={cuisine} />
              {cuisine}
            </button>
          ),
        )}
      </div>
      {available && (
        <div className="suggestions">
          <h4>Try asking</h4>
          {[
            "Find a meal under " + money(profile.budget_paise),
            "Kuch kam teekha dikhao",
          ].map((prompt) => (
            <button disabled={busy} key={prompt} onClick={() => ask(prompt)}>
              {prompt}
              <ArrowUp size={14} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
function Exchange({ run, cart, send, busy, limits, orders }) {
  const user = run.messages.find((m) => m.role === "USER")?.text;
  const answer = run.messages.find((m) => m.role === "ASSISTANT")?.text;
  const result = run.tools.findLast(
    (t) => t.result?.restaurants || t.result?.dishes,
  )?.result;
  const orderID = run.tools.findLast((t) => t.result?.order_id)?.result
    .order_id;
  const order = orders.find((o) => o.order_id === orderID);
  const active = run.status === "ACTIVE";
  return (
    <section className="exchange">
      {user && <div className="bubble">{user}</div>}
      <div className="genie">
        <div className="genie-mark">
          <Sparkles size={17} />
        </div>
        <div className="grow">
          <Activity calls={run.tools} />
          <div
            className="answer"
            role={run.status === "FAILED" ? "alert" : undefined}
          >
            {answer ||
              (active ? (
                <span className="row">
                  <LoaderCircle size={15} className="spin" />
                  Working…
                </span>
              ) : (
                "Turn interrupted. Check your cart and orders."
              ))}
          </div>
          {result && !limits.superseded && (
            <Matches
              result={result}
              requestedId={user?.match(/\bD\d{4}\b/i)?.[0].toUpperCase()}
              cart={cart}
              send={send}
              busy={busy}
              limits={limits}
            />
          )}
          {order && <Timeline order={order} send={send} busy={busy} />}
        </div>
      </div>
    </section>
  );
}

function Composer({ busy, available, ask, send, reply }) {
  const field = useRef(null);
  const [listening, onListen] = useState(false);
  const [value, set] = useState("");
  const label = available ? "Message Genie" : "Search by dish name";
  function submit(e) {
    e.preventDefault();
    if (!value.trim() || busy || listening) return;
    if (available) ask(value.trim());
    else send({ type: "browse", query: { dish_name: value.trim() } });
    set("");
  }
  return (
    <footer>
      {!available && (
        <div className="setup">
          <WifiOff size={14} />
          AI chat needs a Gemini key on the server. Menu search is available.
        </div>
      )}
      {available && (
        <Voice
          reply={reply}
          field={field}
          busy={busy}
          change={set}
          onListen={onListen}
        />
      )}
      <form className="composer" onSubmit={submit}>
        {available ? <Sparkles /> : <Search />}
        <textarea
          ref={field}
          readOnly={busy}
          rows={1}
          aria-label={label}
          placeholder={
            available
              ? "Ask Genie in English or Hinglish…"
              : "Search by dish name…"
          }
          maxLength={available ? 2000 : 200}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing)
              submit(e);
          }}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
        <button
          className="primary"
          aria-label={available ? "Send message" : "Search dishes"}
          disabled={!value.trim() || busy || listening}
        >
          {busy ? <LoaderCircle className="spin" /> : <ArrowUp />}
        </button>
      </form>
      <small>
        Check declared allergens before ordering. All deliveries are simulated.
      </small>
    </footer>
  );
}

export function Chat({
  chat,
  live,
  orders,
  cart,
  send,
  busy,
  index,
  profile,
  ask,
}) {
  const feed = useRef(null);
  const runs = live ? [...chat.runs, live] : chat.runs;
  const pending = !busy && chat.pending;
  // A cart read or clarification can follow the menu. Keep only the last
  // verified menu actionable while the same revision awaits a replacement.
  const change = chat.state.spice_edit;
  const proposal =
    change?.revision === cart.revision && chat.state.options?.length
      ? runs.findLast((r) =>
          r.tools.some((t) => t.result?.restaurants || t.result?.dishes),
        )
      : null;
  useEffect(() => {
    const node = feed.current;
    const target = pending
      ? node.querySelector(".review")
      : node.querySelector(".exchange:last-child");
    if (target)
      target.scrollIntoView({
        block: target.offsetHeight > node.clientHeight ? "start" : "nearest",
      });
    else node.scrollTop = 0;
  }, [
    chat.id,
    runs.length,
    pending?.id,
    pending?.stage,
    live?.messages.at(-1)?.text,
    live?.tools.length,
    runs.at(-1)?.status,
  ]);
  return (
    <>
      <div className="feed" ref={feed}>
        <div className="inner" key={chat.id}>
          {!runs.length && (
            <Welcome
              usual={index.usual}
              available={index.available}
              profile={profile}
              send={send}
              busy={busy}
              ask={ask}
            />
          )}
          {runs.map((run) => (
            <Exchange
              key={run.id}
              run={run}
              cart={cart}
              limits={{
                ...chat.state.limits,
                spice_edit: run === proposal ? change : null,
                superseded: !!change && run !== proposal,
                quantity:
                  run === (proposal ?? runs.at(-1)) ? chat.state.quantity : 1,
                usual_id: run === runs.at(-1) ? chat.state.usual_id : null,
              }}
              send={send}
              busy={busy}
              orders={orders}
            />
          ))}
          {pending && (
            <Review
              key={pending.id}
              pending={pending}
              limits={chat.state.limits}
              send={send}
              busy={busy}
            />
          )}
        </div>
      </div>
      <Composer
        reply={
          chat.runs.at(-1)?.messages.find((m) => m.role === "ASSISTANT")?.text
        }
        key={[chat.id, chat.pending?.id, chat.pending?.stage].join("-")}
        busy={busy}
        available={index.available}
        ask={ask}
        send={send}
      />
    </>
  );
}
