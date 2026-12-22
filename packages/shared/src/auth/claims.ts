// Reads the businesses claim from the access token, to choose what to show (ADR 0010). Not a
// check: the token is not verified here, and the API decides every action.
import { type BusinessActions, readBusinessesClaim } from "../permissions";

/** base64url to text. Through percent escapes, since Hermes has atob but no TextDecoder. */
function decodeBase64Url(part: string): string {
  const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return decodeURIComponent(
    Array.from(binary, (char) => `%${char.charCodeAt(0).toString(16).padStart(2, "0")}`).join(""),
  );
}

/** The token's claims as an object; null when the token can't be read. */
function readClaims(accessToken: string): Record<string, unknown> | null {
  const payload = accessToken.split(".")[1];
  if (!payload) return null;
  try {
    const claims: unknown = JSON.parse(decodeBase64Url(payload));
    return typeof claims === "object" && claims !== null
      ? (claims as Record<string, unknown>)
      : null;
  } catch {
    // Not a JWT we can read: show nothing that needs a business. The API decides anyway, and
    // the app has no error reporter yet (Sentry, ADR 0005).
    return null;
  }
}

function readTime(accessToken: string, claim: "iat" | "exp"): number | null {
  const seconds = readClaims(accessToken)?.[claim];
  return typeof seconds === "number" && Number.isFinite(seconds) ? seconds * 1000 : null;
}
/** When the token was made (`iat`, the server's clock) in ms; null when it can't be read. */
export const tokenMadeAt = (accessToken: string) => readTime(accessToken, "iat");
/** When the token ends (`exp`, the server's clock) in ms; null when it can't be read. */
export const tokenEndsAt = (accessToken: string) => readTime(accessToken, "exp");

/** The person's businesses and actions; empty when the token can't be read. */
export function businessesFromToken(accessToken: string): BusinessActions {
  const claims = readClaims(accessToken);
  return claims ? readBusinessesClaim(claims.businesses) : {};
}

/** True when the token's claims can be read (a readable token with no business is a new owner, B275). */
export const isReadableToken = (accessToken: string): boolean => readClaims(accessToken) !== null;

/**
 * True when the token left some of the person's businesses out (over the cap, B92). Same rule as
 * the API: only the JSON value true counts, so the notice never shows by mistake. Display only.
 */
export const businessesTruncatedFromToken = (accessToken: string): boolean =>
  readClaims(accessToken)?.businesses_truncated === true;

/** The owner web is for people who see every job in a business (ADR 0016). Display only. */
export const canUseOwnerWeb = (businesses: BusinessActions): boolean =>
  Object.values(businesses).some((actions) => actions.includes("job.view_all"));
