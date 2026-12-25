import { useEffect, useRef, useState } from "react";
import { ArrowRight, X, MapPin, Check } from "lucide-react";
import { Brand, Feast } from "./art.jsx";
import { api, human, startDemo, startAccountSession } from "./api.js";

export function Modal({ title, close, children, kind = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      className={kind}
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal-body">
        <div className="row between">
          <h2>{title}</h2>
          <button aria-label="Close" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

// Rounded catalogue centroids as editable demo defaults.
const points = {
  Bengaluru: [12.968014, 77.587095],
  Mumbai: [19.058968, 72.878222],
  Delhi: [28.622484, 77.214566],
  Hyderabad: [17.389228, 78.480361],
  Chennai: [13.06893, 80.274672],
  Pune: [18.51159, 73.874473],
};
const locationFor = (city) => ({
  city,
  lat: points[city][0],
  lng: points[city][1],
  address_label: "Demo point",
});
const diets = {
  veg: "Veg",
  jain: "Jain",
  eggetarian: "Eggetarian",
  nonveg: "Non-veg",
};
function ProfileFields({ profile }) {
  const [address, set] = useState(profile ?? locationFor("Bengaluru"));
  const field = (key, label, type = "text", max) => (
    <label>
      {label}
      <input
        type={type}
        required
        value={address[key]}
        step="any"
        min={max && -max}
        max={max}
        name={key}
        maxLength={200}
        onChange={(e) => set({ ...address, [key]: e.target.value })}
      />
    </label>
  );
  return (
    <>
      <div className="pair">
        <label>
          City
          <select
            name="city"
            value={address.city}
            onChange={(e) => set(locationFor(e.target.value))}
          >
            {Object.keys(points).map((city) => (
              <option key={city}>{city}</option>
            ))}
          </select>
        </label>
        <label>
          Budget (₹)
          <input
            type="number"
            name="budget"
            min="0"
            max="21474836"
            required
            defaultValue={profile ? profile.budget_paise / 100 : 500}
          />
        </label>
      </div>
      <fieldset>
        <legend>Diet</legend>
        <div className="choices">
          {Object.entries(diets).map(([value, title]) => (
            <label key={value}>
              <input
                type="radio"
                name="diet"
                value={value}
                defaultChecked={(profile?.diet ?? "veg") === value}
              />
              {title}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Allergens to exclude</legend>
        <div className="choices">
          {[
            "dairy",
            "egg",
            "gluten",
            "peanut",
            "shellfish",
            "soy",
            "tree_nut",
          ].map((a) => (
            <label key={a}>
              <input
                name="allergens"
                type="checkbox"
                value={a}
                defaultChecked={profile?.allergens.includes(a)}
              />
              <Check size={13} />
              {human(a)}
            </label>
          ))}
        </div>
      </fieldset>
      <details className="address" open={!!profile}>
        <summary>
          <MapPin size={15} />
          {address.address_label}, {address.city} · Edit delivery point
        </summary>
        <p>
          Changing city fills in a demo point. You can set your own coordinates
          for simulated delivery.
        </p>
        {field("address_label", "Address label")}
        <div className="pair">
          {field("lat", "Latitude", "number", 90)}
          {field("lng", "Longitude", "number", 180)}
        </div>
      </details>
    </>
  );
}

export function AccountForm({ profile, onSuccess }) {
  const [signup, setSignup] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const title = profile ? "Save profile" : signup ? "Create account" : "Log in";
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const { email, password, city, diet, address_label, lat, lng, budget } =
      Object.fromEntries(form);
    const data = {
      city,
      diet,
      address_label,
      lat: Number(lat),
      lng: Number(lng),
      budget: Number(budget),
      allergens: form.getAll("allergens"),
    };
    try {
      if (profile) await api("me/profile", data, "PATCH");
      if (profile) await onSuccess(await api("me"));
      else
        await onSuccess(
          await startAccountSession(
            {
              email,
              password,
              ...(signup ? { profile: data } : {}),
            },
            signup,
          ),
        );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function tryDemo() {
    setBusy(true);
    setError("");
    try {
      await onSuccess(await startDemo());
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="account" onSubmit={submit}>
      {!profile && (
        <>
          <div>
            <h1>{signup ? "Your first bite." : "Welcome back."}</h1>
            <p>
              {signup
                ? "Set your preferences to get started."
                : "Log in to your Twiggy Genie kitchen."}
            </p>
          </div>
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              name="email"
              required
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete={signup ? "new-password" : "current-password"}
              name="password"
              required
              minLength="10"
              maxLength="128"
              placeholder="At least 10 characters"
            />
          </label>
        </>
      )}
      {(profile || signup) && <ProfileFields profile={profile} />}
      {error && <span role="alert">{error}</span>}
      <button className="primary wide" disabled={busy}>
        {busy ? "Saving…" : title}
        <ArrowRight size={18} />
      </button>
      {!profile && (
        <>
          <button
            type="button"
            className="wide"
            disabled={busy}
            onClick={tryDemo}
          >
            Try a fresh demo
          </button>
          <small>
            No signup. New simulated account for this tab, valid for 24 hours.
            Veg · peanut excluded · ₹1,200 budget. No real delivery or payment.
          </small>
        </>
      )}
      {!profile && (
        <div className="alternate">
          {signup ? "Already a member?" : "New here?"}{" "}
          <button
            className="link"
            type="button"
            onClick={() => {
              setSignup(!signup);
              setError("");
            }}
          >
            {signup ? "Log in" : "Create account"}
          </button>
        </div>
      )}
    </form>
  );
}

export function Login({ onSuccess }) {
  return (
    <main className="login">
      <section>
        <Brand />
        <div className="inside">
          <Feast />
          <h1>
            Good food,
            <br />
            <em>in your words.</em>
          </h1>
          <p>Tell Genie what you’re craving in English or Hinglish.</p>
        </div>
        <small>Simulated ordering & delivery</small>
      </section>
      <section>
        <AccountForm onSuccess={onSuccess} />
      </section>
    </main>
  );
}
