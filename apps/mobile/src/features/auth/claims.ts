// Reads the businesses claim from the access token, to choose what to show (ADR 0010). Not a
// check: the token is not verified here, and the API decides every action.
import { type BusinessActions, readBusinessesClaim } from "@jovi/shared";

/** base64url to text. Through percent escapes, since Hermes has atob but no TextDecoder. */
function decodeBase64Url(part: string): string {
  const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return decodeURIComponent(
    Array.from(binary, (char) => `%${char.charCodeAt(0).toString(16).padStart(2, "0")}`).join(""),
  );
}

/** The person's businesses and actions; empty when the token can't be read. */
export function businessesFromToken(accessToken: string): BusinessActions {
  const payload = accessToken.split(".")[1];
  if (!payload) return {};
  try {
    const claims: unknown = JSON.parse(decodeBase64Url(payload));
    if (typeof claims !== "object" || claims === null) return {};
    return readBusinessesClaim((claims as { businesses?: unknown }).businesses);
  } catch {
    // Not a JWT we can read: show nothing that needs a business. The API decides anyway, and
    // the app has no error reporter yet (Sentry, ADR 0005).
    return {};
  }
}
