import { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Clock3,
  Dot,
  Flame,
  ListChecks,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Star,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { allowsDiet } from "../../shared/diet.js";
import { money, human } from "./api.js";
import { Plate } from "./art.jsx";

function checks(cart, dish, restaurant, extra = {}) {
  const limits = cart.effective;
  const items = cart.items.map((item) => item.details);
  if (dish) items.push(dish);
  const diets = [...new Set([...limits.diets, extra.diet].filter(Boolean))];
  const allergens = [
    ...new Set([...limits.allergens, ...(extra.allergens ?? [])]),
  ];
  const blocked = allergens.filter((a) =>
    items.some((item) => item.allergens.includes(a)),
  );
  const total =
    cart.total_paise + (dish?.price_paise ?? 0) * (extra.quantity ?? 1);
  const budget = Math.min(
    limits.max_total_paise,
    extra.max_total_paise ?? Infinity,
  );
  const eta = Math.max(cart.eta_minutes, dish?.eta_minutes ?? 0);
  const deadline = Math.min(
    limits.max_eta_minutes ?? Infinity,
    extra.max_eta_minutes ?? Infinity,
  );
  const min = Math.max(limits.min_spice, extra.min_spice ?? 0),
    max = Math.min(limits.max_spice, extra.max_spice ?? 5);
  const heat = [...new Set(items.map((item) => item.spice_level))];
  const same =
    !restaurant || !cart.restaurant_id || restaurant.id === cart.restaurant_id;
  const open =
    !cart.violations.includes("RESTAURANT_CLOSED") &&
    (restaurant?.is_open ?? true);
  const local =
    !cart.violations.includes("CITY_MISMATCH") &&
    (restaurant?.in_delivery_city ?? true);
  return [
    [
      items.every((i) => diets.every((d) => allowsDiet(i, d))),
      "Diet · " + diets.join(" + "),
    ],
    [
      !allergens.length ? null : !blocked.length,
      !allergens.length
        ? "No allergen exclusions specified"
        : blocked.length
          ? "Declared conflict · " + blocked.map(human).join(", ")
          : "No declared " +
            allergens.map(human).join(" or ") +
            " conflict in this dataset",
    ],
    [total <= budget, money(total) + " of " + money(budget) + " budget"],
    [
      deadline === Infinity ? null : eta <= deadline,
      eta +
        " min · " +
        (deadline === Infinity ? "no ETA limit" : deadline + " min limit"),
    ],
    [
      heat.every((v) => v >= min && v <= max)
        ? min === 0 && max === 5
          ? null
          : true
        : false,
      "Spice " +
        heat.join(", ") +
        " / 5 · " +
        (min === 0 && max === 5 ? "no limit" : min + "–" + max + " requested"),
    ],
    [
      open && local && same,
      !open
        ? "Restaurant closed"
        : !local
          ? "Outside delivery city"
          : !same
            ? "Different restaurant from cart"
            : "Restaurant open · in your city",
    ],
  ];
}
export function Receipt({ cart, dish, restaurant, extra, expand = false }) {
  return (
    <details className="receipt" open={expand}>
      <summary>
        <ListChecks size={17} />
        Why this fits
        <ChevronDown size={15} />
      </summary>
      <ul>
        {checks(cart, dish, restaurant, extra).map(([pass, label]) => (
          <li
            key={label}
            className={pass === null ? "neutral" : pass ? "good" : "bad"}
          >
            {pass === null ? (
              <Minus aria-label="Unspecified" />
            ) : pass ? (
              <CircleCheck aria-label="Passed" />
            ) : (
              <CircleAlert aria-label="Failed" />
            )}
            <span>{label}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function Matches({ result, requestedId, cart, send, limits, busy }) {
  const [count, more] = useState(2);
  const change = limits.spice_edit;
  const replacing =
    change?.revision === cart.revision &&
    cart.items.find((i) => i.dish_id === change.dish_id);
  const quantity = replacing?.quantity ?? limits.quantity ?? 1;
  // Project a swap by excluding the outgoing line. The review still comes from MCP.
  if (replacing) {
    const items = cart.items.filter((i) => i.dish_id !== replacing.dish_id);
    cart = {
      ...cart,
      items,
      total_paise: cart.total_paise - replacing.line_total_paise,
      eta_minutes:
        cart.travel_minutes +
        Math.max(0, ...items.map((i) => i.details.prep_minutes)),
      effective: { ...cart.effective, min_spice: 0, max_spice: 5 },
    };
    limits = { ...limits, quantity };
  } else if (
    change &&
    !cart.items.length &&
    change.revision === cart.revision
  ) {
    cart = {
      ...cart,
      effective: { ...cart.effective, min_spice: 0, max_spice: 5 },
    };
  }
  const rows = (
    result.restaurants?.map((r) => [r, r.matching_dish]) ??
    result.dishes.map((d) => [result.restaurant, d])
  ).filter(
    ([, d]) =>
      d.id !== replacing?.dish_id &&
      d.eligible &&
      (!limits.usual_id || d.id === limits.usual_id),
  );
  if (!rows.length) return null;
  // A broad menu can contain multiple portions with the same display name.
  // Only promote an eligible result. Never select or add it automatically.
  const requested = rows.findIndex(([, d]) => d.id === requestedId);
  if (requested > 0) rows.unshift(...rows.splice(requested, 1));
  return (
    <div className="matches">
      {replacing && (
        <strong>
          Replace {quantity} × {replacing.name}
        </strong>
      )}
      {rows.slice(0, count).map(([r, d]) => {
        const blocked = checks(cart, d, r, limits).some(
          ([pass]) => pass === false,
        );
        return (
          <article className="dish" key={d.id}>
            <div className="row">
              <div className="dish-art">
                <Plate name={d.name} />
              </div>
              <div className="grow">
                <div className="row compact">
                  <b
                    className={"food-mark " + d.veg_type}
                    aria-label={d.veg_type}
                    title={d.veg_type}
                  />
                  <h3>{d.name}</h3>
                </div>
                <button
                  className="link menu-link"
                  onClick={() =>
                    send({
                      type: "menu",
                      query: { restaurant_id: r.id, eligible_only: true },
                    })
                  }
                  disabled={busy}
                >
                  {r.name} · Menu
                </button>
                <small className="dish-code">{d.id}</small>
                <div className="row metrics">
                  <Star />
                  {d.rating}
                  <Clock3 />
                  {d.eta_minutes} min
                  <Flame />
                  {d.spice_level}/5
                </div>
              </div>
              <div className="price">
                <strong>{money(d.price_paise)}</strong>
                <button
                  disabled={busy || blocked}
                  className="add"
                  aria-description={d.id}
                  aria-label={
                    (replacing ? "Swap for " : "Add ") +
                    (quantity > 1 ? quantity + " × " : "") +
                    d.name
                  }
                  onClick={() =>
                    send({
                      type: "edit",
                      edit: replacing
                        ? {
                            operation: "swap",
                            dish_id: replacing.dish_id,
                            replacement_dish_id: d.id,
                            replace_spice_at_revision: change.revision,
                          }
                        : { dish_id: d.id, quantity },
                    })
                  }
                >
                  {!replacing && <Plus size={14} />}
                  {replacing ? "Swap" : "Add"}
                  {quantity > 1 ? " " + quantity : ""}
                </button>
              </div>
            </div>
            <Receipt
              cart={cart}
              dish={d}
              restaurant={r}
              extra={limits}
              expand={blocked}
            />
          </article>
        );
      })}
      {count < rows.length && (
        <button className="link" onClick={() => more(count + 4)}>
          Show more ({rows.length - count}) <ChevronDown size={14} />
        </button>
      )}
    </div>
  );
}

export function Cart({
  cart,
  send,
  busy,
  profile,
  open,
  pending,
  spiceEdit,
  limits,
  onRemoveRestriction,
}) {
  const edit = (edit) => send({ type: "edit", edit });
  const empty = cart.items.length === 0;
  const choosing = !!spiceEdit?.dish_id && spiceEdit.revision === cart.revision;
  // The pending range applies to replacement candidates. The old line is
  // still priced and labeled with its original heat until the swap succeeds.
  const extra = choosing
    ? { ...limits, min_spice: undefined, max_spice: undefined }
    : limits;
  const blocked = checks(cart, null, null, extra).some(
    ([pass]) => pass === false,
  );
  const tempAllergens = [
    ...new Set([
      ...(cart.constraints?.allergens ?? []),
      ...(limits?.allergens ?? []),
    ]),
  ].filter((a) => !profile.allergens.includes(a));
  const tempDiet =
    [cart.constraints?.diet, limits?.diet].find(
      (d) => d && d !== profile.diet,
    ) ?? null;
  return (
    <div className="cart-content">
      <div className="cart-scroll">
        {empty ? (
          <section className="empty-cart">
            <div>
              <ShoppingBag size={34} strokeWidth={1.5} />
              <Plus size={16} />
            </div>
            <h3>Ready when you are</h3>
            <p>Pick a dish to start your cart.</p>
            <button
              className="link"
              disabled={busy}
              onClick={() => send({ type: "browse", query: {} })}
            >
              Browse restaurants
            </button>
          </section>
        ) : (
          <>
            <div className="row between">
              <b>{cart.restaurant_name}</b>
              <button
                className="link"
                disabled={busy}
                onClick={() => {
                  if (confirm("Clear all cart items and limits?"))
                    edit({ operation: "clear" });
                }}
              >
                Clear
              </button>
            </div>
            {cart.items.map(
              ({
                dish_id,
                name,
                quantity,
                line_total_paise,
                unit_price_paise,
              }) => {
                const set = (quantity) =>
                  edit({ dish_id, operation: "set", quantity });
                return (
                  <section className="cart-line" key={dish_id}>
                    <div className="row between">
                      <h3>{name}</h3>
                      <strong>{money(line_total_paise)}</strong>
                    </div>
                    <div className="row">
                      <div className="stepper">
                        <button
                          disabled={busy || choosing || quantity === 1}
                          aria-label={"Decrease " + name}
                          onClick={() => set(quantity - 1)}
                        >
                          <Minus />
                        </button>
                        {quantity}
                        <button
                          disabled={busy || choosing || quantity === 99}
                          aria-label={"Increase " + name}
                          onClick={() => set(quantity + 1)}
                        >
                          <Plus />
                        </button>
                      </div>
                      <small>{money(unit_price_paise)} each</small>
                      <button
                        disabled={busy}
                        className="icon remove"
                        aria-label={"Remove " + name}
                        onClick={() => edit({ dish_id, operation: "remove" })}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </section>
                );
              },
            )}
            <Receipt cart={cart} extra={extra} expand />
            {(blocked || cart.violations.length > 0) && (
              <span role="alert">
                Cart needs attention. Edit or clear it to continue.
              </span>
            )}
          </>
        )}
        {(tempDiet || tempAllergens.length > 0) && (
          <section className="saved" aria-label="Temporary session restrictions">
            <div className="row between">
              <h4>This session only</h4>
            </div>
            <div className="row wrap">
              {tempDiet && (
                <span>
                  {tempDiet}{" "}
                  <button
                    className="icon"
                    disabled={busy}
                    aria-label={"Remove temporary diet " + tempDiet}
                    onClick={() =>
                      confirm("Remove temporary " + tempDiet + " filter?") &&
                      onRemoveRestriction?.("diet", tempDiet)
                    }
                  >
                    <X size={12} />
                  </button>
                </span>
              )}
              {tempAllergens.map((a) => (
                <span key={a}>
                  No {human(a)}{" "}
                  <button
                    className="icon"
                    disabled={busy}
                    aria-label={"Remove temporary exclusion " + human(a)}
                    onClick={() =>
                      confirm(
                        "Remove temporary " + human(a) + " exclusion?",
                      ) && onRemoveRestriction?.("allergen", a)
                    }
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          </section>
        )}
        <section className="saved">
          <div className="row between">
            <h4>My preferences</h4>
            <button className="link" onClick={() => open("profile")}>
              Edit
            </button>
          </div>
          <div className="row wrap">
            <span>{profile.diet}</span>
            <span>{money(profile.budget_paise)} budget</span>
            {profile.allergens.map((a) => (
              <span key={a}>No {human(a)}</span>
            ))}
          </div>
        </section>
      </div>
      <div className="cart-footer">
        <div className="row between">
          <b>Subtotal</b>
          <strong>{money(cart.total_paise)}</strong>
        </div>
        {!empty && <p>Estimated delivery · {cart.eta_minutes} min</p>}
        {choosing && (
          <p role="status">Choose a replacement in chat before reviewing.</p>
        )}
        <button
          className="primary wide"
          disabled={
            busy || empty || choosing || blocked || !!cart.violations.length
          }
          onClick={() => (pending ? open("review") : send({ type: "preview" }))}
        >
          <ShoppingBag size={17} />
          {pending ? "See review" : "Review order"}
        </button>
        <small>Simulated orders · No payment</small>
      </div>
    </div>
  );
}

export function Review({ pending, send, busy, limits }) {
  const { quote, stage } = pending;
  const { delivery, cart, expires_at, total_paise } = quote;
  const high = stage === "HIGH_VALUE";
  const [time, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.ceil((Date.parse(expires_at) - time) / 1000);
  return (
    <article className="review" aria-label="Order review">
      <div className="row between">
        <h2>{high ? "Extra approval" : "Review your order"}</h2>
        <span className="countdown">
          {seconds <= 0
            ? "Expired"
            : Math.floor(seconds / 60) +
              ":" +
              String(seconds % 60).padStart(2, "0")}
        </span>
      </div>
      {quote.requires_high_value_ack && (
        <p className="caution">
          {money(total_paise)} is above ₹2,000.{" "}
          {high
            ? "Confirm this amount separately to place the simulated order."
            : "A second approval will be required."}
        </p>
      )}
      <p>
        {cart.restaurant_name} ({cart.restaurant_id}) · {quote.eta_minutes} min
        <br />
        <small>
          {quote.eta_minutes - cart.travel_minutes} min prep +{" "}
          {cart.travel_minutes} min travel
        </small>
      </p>
      {cart.items.map((i) => (
        <div key={i.dish_id} className="row between review-line">
          <span>
            {i.quantity} × {i.name}
            <small>
              {i.dish_id} · {money(i.unit_price_paise)} each
            </small>
          </span>
          <b>{money(i.line_total_paise)}</b>
        </div>
      ))}
      <div className="row between total">
        <b>Total payable</b>
        <strong>{money(total_paise)}</strong>
      </div>
      <div className="row compact">
        <MapPin size={15} />
        {delivery.address_label}, {delivery.city} · {delivery.lat},{" "}
        {delivery.lng}
      </div>
      <Receipt cart={cart} extra={limits} />
      <button
        className="primary wide"
        disabled={busy}
        onClick={() => send({ type: seconds <= 0 ? "preview" : "approve" })}
      >
        {seconds <= 0
          ? "Refresh expired review"
          : high
            ? "Approve " + money(total_paise) + " and place order"
            : quote.requires_high_value_ack
              ? "Approve review"
              : "Confirm simulated order"}
      </button>
      <small>Simulation only. No charge or real delivery.</small>
    </article>
  );
}

const steps = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];
export function Timeline({ order, send, busy }) {
  const { status, events, order_id, restaurant_name, items, total_paise } =
    order;
  const cancelled = status === "CANCELLED";
  return (
    <article className="timeline">
      <div className="row between">
        <h3>{restaurant_name}</h3>
        <b>{money(total_paise)}</b>
      </div>
      <p>{items.map((i) => i.quantity + " × " + i.name).join(", ")}</p>
      <div className="row status" role="status">
        {cancelled ? <X /> : <Truck />} {human(status.toLowerCase())} ·
        Simulated
      </div>
      <ol>
        {(cancelled ? events.map((e) => e.status) : steps).map((s) => {
          const event = events.find((e) => e.status === s);
          return (
            <li key={s} className={event ? "reached" : ""}>
              {event ? <Check /> : <Dot />}
              <span>{human(s.toLowerCase())}</span>
              <small>
                {event
                  ? new Date(event.occurred_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "—"}
              </small>
            </li>
          );
        })}
      </ol>
      <div className="row between">
        <small>
          #{order_id.slice(0, 8)} ·{" "}
          {new Date(order.created_at).toLocaleDateString()}
        </small>
        {["PLACED", "ACCEPTED"].includes(status) && (
          <button
            disabled={busy}
            className="link"
            onClick={() => {
              if (confirm("Cancel this order from " + restaurant_name + "?"))
                send({ type: "cancel", order_id });
            }}
          >
            Cancel order
          </button>
        )}
      </div>
    </article>
  );
}
