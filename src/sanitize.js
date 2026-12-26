// Defense-in-depth sanitizer for untrusted catalogue text (restaurant/dish
// names, cuisines, descriptions, tags). Never interpolates into instructions;
// removes invisible zero-width, bidi override, and control characters.
const UNSAFE_CHARS =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

export function sanitizeUntrustedText(value) {
  if (typeof value !== "string") return "";
  return value.normalize("NFC").replace(UNSAFE_CHARS, "").trim();
}
