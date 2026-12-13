import { type PermissionKey, permissionKeySchema } from "@jovi/shared";
import { createRemoteJWKSet, errors, type JWTVerifyGetKey, jwtVerify } from "jose";
import { z } from "zod";
import { AppError } from "../errors";

/**
 * Who is calling: each business of an active membership, with the role's actions there (ADR 0010).
 * Empty when the person is in no business. Checks use the business of the record, never a pick.
 */
export interface Caller {
  userId: string;
  businesses: Readonly<Record<string, readonly PermissionKey[]>>;
}

/** Returns the caller, or throws 401 token_invalid (bad token) or 503 auth_unavailable (keys unreachable). */
export type TokenVerifier = (token: string) => Promise<Caller>;

export const tokenInvalid = (cause?: unknown) =>
  new AppError({ kind: "unauthorized", code: "token_invalid", message: "Sign in again", cause });

/**
 * A bad token is the caller's fault (401). Not reaching the public keys is ours (503): the app
 * must not sign people out, and the outage must reach the logs and Sentry.
 */
function isBadToken(error: unknown) {
  if (error instanceof z.ZodError) return true;
  // jose throws the plain JOSEError when the key endpoint answers badly (not 200, not JSON).
  if (!(error instanceof errors.JOSEError) || error.constructor === errors.JOSEError) return false;
  return !(error instanceof errors.JWKSTimeout || error instanceof errors.JWKSInvalid);
}

const claimsSchema = z.object({
  sub: z.uuid(),
  role: z.literal("authenticated"),
  businesses: z.unknown().optional(),
});

const businessIdSchema = z.uuid();

/** Only known keys count. Anything else in the claim is dropped, never trusted. */
function readPermissions(claim: unknown): PermissionKey[] {
  if (!Array.isArray(claim)) return [];
  return claim.flatMap((key) => {
    const parsed = permissionKeySchema.safeParse(key);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Only business ids that are UUIDs count; a null-prototype map so no key reaches Object's. */
function readBusinesses(claim: unknown): Record<string, PermissionKey[]> {
  const businesses: Record<string, PermissionKey[]> = Object.create(null);
  if (typeof claim !== "object" || claim === null || Array.isArray(claim)) return businesses;
  for (const [id, keys] of Object.entries(claim)) {
    if (businessIdSchema.safeParse(id).success) businesses[id] = readPermissions(keys);
  }
  return businesses;
}

/**
 * Checks Supabase access tokens with the project's public keys (JWKS). Shared-secret HS256
 * tokens are refused: Supabase advises asymmetric keys. Tests pass a local key set.
 */
export function createSupabaseTokenVerifier(
  supabaseUrl: string,
  keys: JWTVerifyGetKey = createRemoteJWKSet(
    new URL(`${supabaseUrl}/auth/v1/.well-known/jwks.json`),
  ),
): TokenVerifier {
  const issuer = `${supabaseUrl}/auth/v1`;
  return async (token) => {
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer,
        audience: "authenticated",
        algorithms: ["ES256", "RS256"],
      });
      const claims = claimsSchema.parse(payload);
      return { userId: claims.sub, businesses: readBusinesses(claims.businesses) };
    } catch (error) {
      if (isBadToken(error)) throw tokenInvalid(error);
      throw new AppError({
        kind: "unavailable",
        code: "auth_unavailable",
        message: "Try again in a minute",
        cause: error,
      });
    }
  };
}

/** Used when no Supabase project is set: every token is refused (deny by default). */
export const rejectAllTokens: TokenVerifier = () => Promise.reject(tokenInvalid());
