// The join link an owner sends a tech (ADR 0020: no SMS in V0, the owner sends it). One function
// builds it and one reads it, so the web invite dialog and the phone join sheet share the format.
// The token sits after `#`, so it is never in a path or query that servers log (B130, #351).

const PREFIX = "jovi://join#t=";

/** `jovi://join#t=<token>`, the token URL-encoded. */
export const inviteLink = (token: string): string => `${PREFIX}${encodeURIComponent(token)}`;

/** The token of a `jovi://join#t=...` link, or null for any other URL. */
export const inviteTokenFrom = (url: string): string | null => {
  if (!url.startsWith(PREFIX)) return null;
  const raw = url.slice(PREFIX.length);
  if (raw === "" || raw.includes("&")) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
};
