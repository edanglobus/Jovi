import { type PermissionKey, permissionKeySchema } from "@jovi/shared";
import { createRemoteJWKSet, errors, type JWTVerifyGetKey, jwtVerify } from "jose";
import { z } from "zod";
import { AppError } from "../errors";

/** Who is calling. businessId is null when the token was issued without one (issue #19). */
export interface Caller {
  userId: string;
  businessId: string | null;
  permissions: PermissionKey[];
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
  business_id: z.uuid().optional(),
  permissions: z.unknown().optional(),
});

/** Only known keys count. Anything else in the claim is dropped, never trusted. */
function readPermissions(claim: unknown): PermissionKey[] {
  if (!Array.isArray(claim)) return [];
  return claim.flatMap((key) => {
    const parsed = permissionKeySchema.safeParse(key);
    return parsed.success ? [parsed.data] : [];
  });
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
      return {
        userId: claims.sub,
        businessId: claims.business_id ?? null,
        permissions: readPermissions(claims.permissions),
      };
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
