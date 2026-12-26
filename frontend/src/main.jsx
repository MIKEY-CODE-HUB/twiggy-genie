import { Groups, invitation } from "./groups.jsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ChevronDown,
  History,
  LoaderCircle,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Plus,
  ReceiptText,
  Settings2,
  ShoppingBag,
  Store,
  Users,
  X,
} from "lucide-react";
import { isApproval } from "../../shared/approval.js";
import { api, turn, endSession } from "./api.js";
import { watchOrder } from "./order-events.js";
import { Brand } from "./art.jsx";
import { AccountForm, Login, Modal } from "./account.jsx";
import { Cart, Timeline } from "./commerce.jsx";
import { Chat } from "./chat.jsx";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/fraunces";
import "./style.css";

function Navigation({ user, chat, index, busy, select, send, open, logout }) {
  const identity = user.email?.split("@")[0] || "Demo " + user.id.slice(0, 8);
  return (
    <nav>
      <Brand />
      <button className="new" disabled={busy} onClick={() => select()}>
        <Plus />
        New chat
      </button>
      <button
        disabled={busy}
        onClick={() => send({ type: "browse", query: {} })}
      >
        <Store />
        Browse menus
      </button>
      <button onClick={() => open("orders")}>
        <ReceiptText />
        My orders
      </button>
      <button disabled={busy} onClick={() => open("groups")}>
        <Users />
        Shared meals
      </button>
      <h4>
        <History />
        Recent chats
      </h4>
      <div className="history">
        {index.conversations.map((c) => (
          <button
            disabled={busy}
            aria-current={chat.id === c.id}
            key={c.id}
            onClick={() => select(c.id)}
          >
            <MessageCircle />
            <span>{c.title}</span>
          </button>
        ))}
      </div>
      <div className="identity row">
        <button
          className="grow"
          aria-label="Edit profile"
          onClick={() => open("profile")}
        >
          <b>{identity[0]}</b>
          <span>
            {identity}
            <small>My profile</small>
          </span>
          <Settings2 />
        </button>
        <button aria-label="Log out" onClick={logout}>
          <LogOut />
        </button>
      </div>
    </nav>
  );
}

// Reconnect to the existing order stream. Only the server advances a status.
function Watch({ id, update, onConnection }) {
  useEffect(() => {
    const stop = watchOrder(id, update, (failed) => onConnection(id, failed));
    return () => {
      stop();
      onConnection(id, false);
    };
  }, [id, update, onConnection]);
  return null;
}
const terminal = (order) => ["CANCELLED", "DELIVERED"].includes(order.status);
const loading = (
  <div className="loading" role="status">
    <LoaderCircle className="spin" />
    Opening the kitchen…
  </div>
);

function Kitchen({ user, setUser }) {
  const [chat, setChat] = useState(null),
    [index, setIndex] = useState(null),
    [cart, setCart] = useState(null),
    [orders, setOrders] = useState([]);
  const [modal, modalSet] = useState(() => (invitation() ? "groups" : "")),
    [error, fail] = useState(""),
    [live, stream] = useState(null),
    [working, work] = useState(false),
    [offline, connection] = useState({});
  const active = chat?.runs.at(-1)?.status === "ACTIVE";
  const busy = working || active;
  const lock = useRef(false),
    sequence = useRef(0);
  const report = useCallback(
    (e) => {
      if (e.status === 401) setUser(null);
      else fail(e.message || "Couldn’t connect. Retry shortly.");
    },
    [setUser],
  );
  const refresh = useCallback(async (id, create = false) => {
    const request = ++sequence.current;
    if (create) id = (await api("conversations", {})).id;
    const [list, current, history] = await Promise.all([
      api("conversations"),
      api("cart"),
      api("orders"),
    ]);
    // Per-tab convenience only. The API still authorizes the conversation.
    const previous = sessionStorage.getItem("twiggy_chat");
    id ??=
      list.conversations.find((c) => c.id === previous)?.id ??
      list.conversations[0]?.id;
    if (!id) {
      const initial = await api("conversations", {});
      list.conversations.push(initial);
      id = initial.id;
    }
    const detail = await api("conversations/" + id);
    if (request !== sequence.current) return;
    sessionStorage.setItem("twiggy_chat", id);
    setIndex(list);
    setCart(current);
    setOrders(history.orders);
    setChat(detail);
  }, []);
  useEffect(() => {
    refresh().catch(report);
  }, [refresh, report]);
  useEffect(() => {
    if (!chat || working) return;
    const resume = () => {
      if (!lock.current) refresh(chat.id).catch(report);
    };
    const timer = active ? setInterval(resume, 1500) : undefined;
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
    };
  }, [chat, working, active, refresh, report]);
  const update = useCallback(
    (order) => {
      setOrders((old) =>
        old.map((item) => (item.order_id === order.order_id ? order : item)),
      );
      if (order.status === "DELIVERED")
        api("conversations").then(setIndex).catch(report);
    },
    [report],
  );
  const onConnection = useCallback(
    (id, value) => connection((old) => ({ ...old, [id]: value })),
    [],
  );
  function open(name) {
    if (name === "review") {
      modalSet("");
      requestAnimationFrame(() =>
        document.querySelector(".review")?.scrollIntoView({ block: "nearest" }),
      );
      return;
    }
    modalSet(name);
  }
  async function select(id) {
    if (busy || lock.current) return;
    lock.current = true;
    open("");
    work(true);
    fail("");
    try {
      await refresh(id, !id);
    } catch (e) {
      report(e);
    } finally {
      work(false);
      lock.current = false;
    }
  }
  async function submit(payload) {
    if (busy || lock.current) return;
    lock.current = true;
    work(true);
    fail("");
    open("");
    sequence.current++;
    const client_message_id = crypto.randomUUID();
    const message =
      payload.text ||
      {
        preview: "Review my order",
        approve: "Approve this review",
        browse: "Browse menus",
        edit: "Edit cart",
        cancel: "Cancel order",
        menu: "See menu",
        usual: "My usual",
        moment: "Suggestions for now",
      }[payload.action.type];
    const tools = new Map();
    let answer = "";
    const show = () =>
      stream({
        id: client_message_id,
        messages: [
          { role: "USER", text: message },
          { role: "ASSISTANT", text: answer },
        ],
        status: "ACTIVE",
        tools: [...tools.values()],
      });
    show();
    try {
      await turn(chat.id, { client_message_id, ...payload }, (event, data) => {
        if (event.startsWith("tool_")) tools.set(data.id, data);
        if (event === "assistant_text") answer += data.text;
        if (event === "turn_completed") answer = data.text;
        if (event === "turn_failed") answer = data.message;
        if (event === "cart_updated") setCart(data);
        if (event === "order_placed")
          setOrders((prev) => [
            data,
            ...prev.filter((o) => o.order_id !== data.order_id),
          ]);
        show();
      });
    } catch (e) {
      report(e);
    } finally {
      try {
        await refresh(chat.id);
      } catch (e) {
        report(e);
      }
      stream(null);
      work(false);
      lock.current = false;
    }
  }
  function send(action) {
    const pending = chat.pending;
    if (action.type === "approve" && !pending) return;
    submit(
      action.type === "approve"
        ? { action, reply_to: { id: pending.id, stage: pending.stage } }
        : { action },
    );
  }
  function ask(text) {
    const pending = chat.pending;
    submit(
      pending && isApproval(text)
        ? { text, reply_to: { id: pending.id, stage: pending.stage } }
        : { text },
    );
  }
  async function logout() {
    try {
      await endSession();
      setUser(null);
    } catch (e) {
      report(e);
    }
  }
  if (!chat)
    return error ? (
      <div className="loading" role="alert">
        {error}
        <button onClick={() => location.reload()}>Reload</button>
      </div>
    ) : (
      loading
    );
  const { profile } = user;
  const count = cart.items.reduce((n, i) => n + i.quantity, 0);
  const nav = (
    <Navigation {...{ chat, user, index, busy, select, send, open, logout }} />
  );
  async function removeRestriction(kind, value) {
    if (busy || lock.current) return;
    lock.current = true;
    work(true);
    fail("");
    try {
      const payload = { kind, value };
      const inCart =
        kind === "allergen"
          ? (cart.constraints?.allergens ?? []).includes(value)
          : cart.constraints?.diet === value;
      const inChat =
        kind === "allergen"
          ? (chat.state?.limits?.allergens ?? []).includes(value)
          : chat.state?.limits?.diet === value;
      if (inCart) await api("cart/restrictions/remove", payload);
      if (inChat)
        await api("conversations/" + chat.id + "/restrictions/remove", payload);
      await refresh(chat.id);
    } catch (e) {
      report(e);
    } finally {
      work(false);
      lock.current = false;
    }
  }
  const basket = (
    <Cart
      {...{ cart, send, busy, open, profile, pending: chat.pending }}
      spiceEdit={chat.state.spice_edit}
      limits={chat.state.limits}
      onRemoveRestriction={removeRestriction}
    />
  );
  const reconnecting = Object.values(offline).some(Boolean) || active;
  return (
    <main className="kitchen">
      {orders
        .filter((o) => !terminal(o))
        .map((o) => (
          <Watch
            key={o.order_id}
            id={o.order_id}
            update={update}
            onConnection={onConnection}
          />
        ))}
      <aside className="side">{nav}</aside>
      <section className="conversation">
        <header className="row">
          <button
            className="icon mobile"
            aria-label="Navigation"
            onClick={() => open("nav")}
          >
            <Menu />
          </button>
          <button className="location row" onClick={() => open("profile")}>
            <MapPin />
            <span>
              <small>Deliver to</small>
              <b>
                {profile.address_label}, {profile.city}
              </b>
            </span>
            <ChevronDown size={14} />
          </button>
          <span className="simulation">Simulation</span>
          <button
            className="icon mobile basket"
            aria-label={"Cart, " + count + " items"}
            onClick={() => open("cart")}
          >
            <ShoppingBag />
            {count}
          </button>
        </header>
        {error && (
          <div className="notice row between" role="alert">
            {error}
            <button
              onClick={() => {
                fail("");
                refresh(chat.id).catch(report);
              }}
            >
              Refresh
            </button>
            <button aria-label="Dismiss" onClick={() => fail("")}>
              <X size={16} />
            </button>
          </div>
        )}
        {reconnecting && (
          <div className="notice" role="status">
            Reconnecting to saved activity…
          </div>
        )}
        <Chat
          {...{ chat, live, orders, cart, send, busy, index, profile, ask }}
        />
      </section>
      <aside className="right">
        <header className="row">
          <ShoppingBag size={21} />
          <h2>Your cart</h2>
          <span className="badge">{count}</span>
        </header>
        {basket}
      </aside>
      {modal && (
        <Modal
          key={modal}
          title={
            {
              nav: "Menu",
              profile: "Your profile",
              cart: "Your cart",
              orders: "My orders",
              groups: "Shared meals",
            }[modal]
          }
          kind={modal}
          close={() => {
            if (modal === "groups") {
              if (invitation())
                history.replaceState(null, "", location.pathname);
              refresh(chat.id).catch(report);
            }
            open("");
          }}
        >
          {modal === "groups" && (
            <Groups
              orders={async () => {
                await refresh(chat.id);
                open("orders");
              }}
            />
          )}
          {modal === "nav" && nav}
          {modal === "profile" && (
            <AccountForm
              profile={profile}
              onSuccess={async (user) => {
                setUser(user);
                await refresh(chat.id);
                open("");
              }}
            />
          )}
          {modal === "orders" &&
            (orders.length ? (
              orders.map((order) => (
                <Timeline key={order.order_id} {...{ order, send, busy }} />
              ))
            ) : (
              <p>No simulated orders yet.</p>
            ))}
          {modal === "cart" && basket}
        </Modal>
      )}
    </main>
  );
}

function App() {
  const [user, setUser] = useState(),
    [error, fail] = useState("");
  useEffect(() => {
    api("me")
      .then(setUser)
      .catch((e) => (e.status === 401 ? setUser(null) : fail(e.message)));
  }, []);
  if (error)
    return (
      <div className="loading" role="alert">
        {error}
        <button className="link" onClick={() => location.reload()}>
          Try again
        </button>
      </div>
    );
  if (user === undefined) return loading;
  return user ? (
    <Kitchen user={user} setUser={setUser} />
  ) : (
    <Login onSuccess={setUser} />
  );
}
createRoot(document.getElementById("root")).render(<App />);
