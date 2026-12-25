import { useEffect, useRef, useState } from "react";
import { Copy, Users, RefreshCw, Plus, Minus } from "lucide-react";
import { api, money, human } from "./api.js";

export function invitation() {
  return /^#join=([a-f0-9-]{36})$/i.exec(location.hash)?.[1];
}
const seat = (n) => (n === 1 ? "Organizer" : "Guest " + (n - 1));
function Invite({ group: g, act, busy }) {
  const [message, set] = useState("");
  const link = location.origin + "/#join=" + g.invite;
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      set("Link copied");
    } catch {
      set("Select the link and copy it manually.");
    }
  }
  return (
    <div className="invitation">
      {g.invite && Date.parse(g.expires_at) > Date.now() ? (
        <>
          <label>
            Join link · valid until{" "}
            {new Date(g.expires_at).toLocaleTimeString()}
            <input
              readOnly
              aria-label="Join link"
              value={link}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <div className="row between">
            <button className="link" onClick={copy}>
              <Copy size={15} />
              Copy link
            </button>
            <button
              className="link"
              disabled={busy}
              onClick={() => act("revoke")}
            >
              Revoke link
            </button>
          </div>
          <span role="status">{message}</span>
        </>
      ) : (
        <button className="link" disabled={busy} onClick={() => act("renew")}>
          Create fresh link
        </button>
      )}
    </div>
  );
}
function GroupReview({ review, approve, busy }) {
  const ref = useRef(null);
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    ref.current.focus();
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [review.stage]);
  const extra = review.stage === "HIGH_VALUE";
  const expired = Date.parse(review.expires_at) <= now;
  return (
    <section className="group-panel" tabIndex={-1} ref={ref}>
      <h3>{extra ? "Extra approval above ₹2,000" : "Review group order"}</h3>
      {review.cart.items.map((i) => (
        <p key={i.dish_id}>
          {i.quantity} × {i.name} · {money(i.line_total_paise)}
        </p>
      ))}
      <p>
        {review.delivery.address_label}, {review.delivery.city} ·{" "}
        {review.eta_minutes} min
      </p>
      <b>Total {money(review.total_paise)} · simulated</b>
      {expired ? (
        <p role="alert">Review expired. Request a new preview.</p>
      ) : (
        <button className="primary wide" disabled={busy} onClick={approve}>
          {extra
            ? "Approve extra " + money(review.total_paise) + " and place"
            : review.requires_high_value_ack
              ? "Approve group review"
              : "Confirm simulated group order"}
        </button>
      )}
    </section>
  );
}

export function Groups({ orders }) {
  const [group, show] = useState(null),
    [review, quote] = useState(null),
    [busy, setBusy] = useState(false),
    [error, fail] = useState("");
  const [choices, offer] = useState([]),
    [list, setList] = useState([]),
    [code, invite] = useState(invitation);
  const serial = useRef(0);
  useEffect(() => {
    let ignore = false;
    Promise.all([api("groups"), api("restaurants/search", {})])
      .then(([groups, res]) => {
        if (!ignore) {
          setList(groups);
          offer(res.restaurants);
        }
      })
      .catch((e) => fail(e.message));
    return () => {
      ignore = true;
    };
  }, []);
  async function refresh(id) {
    const n = ++serial.current;
    const current = await api("groups/" + id);
    if (n !== serial.current) return;
    show(current);
    if (current.ordered) {
      quote(null);
      fail("");
    } else if (review && current.cart.revision !== review.cart.revision) {
      quote(null);
      fail("The group changed. Review again.");
    }
  }
  useEffect(() => {
    if (!group || busy) return;
    const timer = setInterval(() => {
      if (!document.hidden)
        refresh(group.id).catch(() =>
          fail("Connection interrupted. Refresh this meal."),
        );
    }, 5000);
    return () => clearInterval(timer);
  }, [group, busy, review]);
  async function act(type, fields = {}) {
    if (busy) return;
    serial.current++;
    setBusy(true);
    fail("");
    try {
      const result =
        type === "open"
          ? fields
          : await api("groups", {
              type,
              ...(group ? { id: group.id } : {}),
              ...fields,
            });
      if (type === "join") {
        invite(null);
        history.replaceState(null, "", location.pathname);
      }
      if (type === "preview") {
        quote({ ...result, stage: "REVIEW" });
        return;
      }
      if (result.stage === "HIGH_VALUE") {
        quote({ ...review, stage: result.stage });
        return;
      }
      quote(null);
      await refresh(result.id ?? group.id);
    } catch (e) {
      quote(null);
      if (group) await refresh(group.id).catch(() => {});
      fail(
        e.code === "NOT_FOUND"
          ? "This invitation or meal is unavailable. Ask for a current link."
          : e.message,
      );
    } finally {
      setBusy(false);
    }
  }
  const alert = error && (
    <p className="group-error" role="alert">
      {error}
    </p>
  );
  if (!group)
    return (
      <div className="group-stack">
        <p>
          The organizer sets the budget, receives delivery and covers the
          simulated total. No real payment. Everyone shares the strictest diet
          and all declared exclusions. Other seats can see these combined limits
          and your contributions.
        </p>
        {alert}
        {code ? (
          <button
            className="primary wide"
            disabled={busy}
            onClick={() => act("join", { invite: code })}
          >
            Join shared meal
          </button>
        ) : (
          <>
            <form
              className="group-panel"
              onSubmit={(e) => {
                e.preventDefault();
                act("create", {
                  restaurant_id: e.currentTarget.elements.restaurant.value,
                });
              }}
            >
              <label>
                Choose a restaurant
                <select name="restaurant" required>
                  <option value="">Select one</option>
                  {choices.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} · {r.cuisine}
                    </option>
                  ))}
                </select>
              </label>
              <button className="primary wide" disabled={busy}>
                <Users size={16} />
                Start shared meal
              </button>
            </form>
            {list.map((g, i) => (
              <button
                className="link"
                key={g.id}
                onClick={() => act("open", { id: g.id })}
              >
                {g.restaurant.name} · {g.ordered ? "Ordered" : "Open"} · #
                {list.length - i}
              </button>
            ))}
          </>
        )}
      </div>
    );
  const g = group,
    c = g.cart;
  const edit = (dish_id, operation, quantity) =>
    act("edit", { dish_id, operation, quantity });
  return (
    <div className="group-stack">
      <div className="row between">
        <h3>{g.restaurant}</h3>
        <button
          className="link"
          disabled={busy}
          onClick={() => act("open", { id: g.id })}
        >
          <RefreshCw size={15} />
          Refresh meal
        </button>
      </div>
      {alert}
      {g.ordered ? (
        <>
          <strong>{human(g.status)} · Simulated group order</strong>
          {g.host && (
            <button className="primary" onClick={orders}>
              Track or cancel in My orders
            </button>
          )}
        </>
      ) : (
        <>
          {g.host && <Invite group={g} act={act} busy={busy} />}
          <section className="group-panel">
            <b>
              {g.members.length} of 8 seats · You are {seat(g.seat)}
            </b>
            <p>
              {c.effective.diets.join(", ")} ·{" "}
              {c.effective.allergens.length
                ? "Exclude " + c.effective.allergens.map(human).join(", ")
                : "No declared exclusions"}{" "}
              · 12 portions per seat
            </p>
            <p>
              The organizer sets the budget and delivery point, approves the
              order and covers the simulated total. No real payment.
            </p>
            {g.members.map((m) => (
              <div key={m.seat} className="group-seat">
                <b>{seat(m.seat)}</b>
                {!m.items.length && <small> · Choosing</small>}
                {m.items.map((i) => {
                  const dish = c.items.find((d) => d.dish_id === i.dish_id);
                  return (
                    <div key={i.dish_id} className="row between">
                      <span className="grow">
                        {i.quantity} × {dish.name} ·{" "}
                        {money(dish.unit_price_paise * i.quantity)}
                      </span>
                      {m.seat === g.seat && (
                        <>
                          <button
                            className="icon"
                            aria-label={"Decrease my " + dish.name}
                            disabled={busy}
                            onClick={() =>
                              i.quantity === 1
                                ? edit(i.dish_id, "remove")
                                : edit(i.dish_id, "set", i.quantity - 1)
                            }
                          >
                            <Minus size={16} />
                          </button>
                          <button
                            className="icon"
                            aria-label={"Increase my " + dish.name}
                            disabled={busy}
                            onClick={() => edit(i.dish_id, "add")}
                          >
                            <Plus size={16} />
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
            <strong>
              {money(c.total_paise)} of {money(c.effective.max_total_paise)}
              {c.items.length > 0 ? " · " + c.eta_minutes + " min" : ""}
            </strong>
            {c.violations.map((v) => (
              <p key={v} role="alert">
                {human(v)}
              </p>
            ))}
            {g.host && (
              <button
                className="primary wide"
                disabled={busy || !c.items.length || !!c.violations.length}
                onClick={() => act("preview")}
              >
                Review shared meal
              </button>
            )}
          </section>
          {review && (
            <GroupReview
              review={review}
              busy={busy}
              approve={() =>
                act("approve", {
                  stage: review.stage,
                  confirmation_id: review.confirmation_id,
                })
              }
            />
          )}
          <h3>For everyone</h3>
          {!g.menu.length && (
            <p>No further matches under this group's limits.</p>
          )}
          {g.menu.map((d) => (
            <div className="row between" key={d.id}>
              <div className="grow">
                <b>{d.name}</b>
                <p>
                  {money(d.price_paise)} · Spice {d.spice_level} ·{" "}
                  {d.allergens.map(human).join(", ") || "No listed allergens"}
                </p>
              </div>
              <button
                className="link"
                disabled={busy}
                onClick={() => edit(d.id, "add")}
                aria-label={"Contribute " + d.name}
              >
                <Plus size={16} />
                Add
              </button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
