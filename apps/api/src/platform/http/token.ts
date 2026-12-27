import { type PermissionKey, readBusinessesClaim } from "@jovi/shared";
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
  /**
   * The token hook left out memberships over its cap of 20 (B92); those businesses answer 404.
   * The verifier always sets it. Optional so hand-made test callers need not; absent means false.
   */
  businessesTruncated?: boolean;
  /** The Supabase session of this token (`session_id` claim), as sent: check it is a UUID before use. */
  sessionId?: string;
  /** When this session's 2-step code was entered (B680). Not set: no code. */
  codeAt?: Date;
  /**
   * The Bearer token itself, set by the auth middleware. Only the files module reads it, to sign
   * Storage links as the caller (B170). Never logged.
   */
  accessToken?: string;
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
  businesses_truncated: z.unknown().optional(),
  session_id: z.string().optional(),
  aal: z.unknown().optional(),
  amr: z.unknown().optional(),
});

/** How the session was proven, as Auth writes it: `timestamp` is in whole seconds. */
const stepsSchema = z.array(z.object({ method: z.string(), timestamp: z.number().int() }));

/**
 * The time of the newest 2-step code. The log in itself is `otp` (ADR 0015), so only `totp` counts,
 * and only at `aal2`. A broken `amr` means no code; the token stays good.
 */
function readCodeAt(aal: unknown, amr: unknown): Date | undefined {
  const steps = stepsSchema.safeParse(amr);
  if (aal !== "aal2" || !steps.success) return undefined;
  const times = steps.data.filter((step) => step.method === "totp").map((step) => step.timestamp);
  return times.length > 0 ? new Date(Math.max(...times) * 1000) : undefined;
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
      const codeAt = readCodeAt(claims.aal, claims.amr);
      return {
        userId: claims.sub,
        businesses: readBusinessesClaim(claims.businesses),
        // Only the JSON value true counts: a bad flag never fails a valid token.
        businessesTruncated: claims.businesses_truncated === true,
        ...(claims.session_id ? { sessionId: claims.session_id } : {}),
        ...(codeAt ? { codeAt } : {}),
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
