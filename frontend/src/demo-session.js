// A demo belongs to this tab. It never replaces the HttpOnly account cookie.
export function demoSession(storage) {
  const key = "twiggy_demo_session";
  return {
    token: () => storage?.getItem(key) || "",
    set(token) {
      if (!storage) throw new Error("Enable session storage to use a demo.");
      storage.setItem(key, token);
      storage.removeItem("twiggy_chat");
    },
    clear() {
      storage?.removeItem(key);
      storage?.removeItem("twiggy_chat");
    },
  };
}
export const demo = demoSession(
  typeof window === "undefined" ? undefined : window.sessionStorage,
);
export function sessionOptions(options = {}, token = demo.token()) {
  return token
    ? {
        ...options,
        credentials: "omit",
        headers: { ...options.headers, Authorization: "Bearer " + token },
      }
    : options;
}
