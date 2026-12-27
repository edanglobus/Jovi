// Supabase Auth adapter of the session port (ADR 0015, spike in specs/2026-12-13-0840-login).
// Admin calls use the secret key in `apikey` only (sb_secret_ keys are not JWTs). Token values
// from generate_link and verify never leave this file: not returned, stored, logged or in errors.
// Refresh and log out (B118) send the person's own tokens; those never go in a log or error either.
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Db } from "../../platform/db";
import type { Logger } from "../../platform/logger";
import type { ErrorReporter } from "../../platform/monitoring";
import type { MintedSession, RefreshedSession, SessionMinter } from "./port";
import { authUnavailable, logMinted, sessionMayExist } from "./unavailable";

export interface SupabaseSessionMinterDeps {
  url: string;
  secretKey: string;
  fetch: typeof globalThis.fetch;
  db: Db;
  logger: Logger;
  errorReporter: ErrorReporter;
}

const timeoutMs = 10_000;
const PLACEHOLDER_DOMAIN = "@login.invalid";
const placeholderEmail = () => `${randomUUID()}${PLACEHOLDER_DOMAIN}`;

const userBody = z.object({ id: z.string(), email: z.string().nullish() });
const linkBody = z.object({ hashed_token: z.string().min(1) });
const sessionBody = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_at: z.number().int().positive(),
});
/** The claims refresh reads from the access token Supabase just sent over TLS (no check needed). */
const accessClaims = z.object({ sub: z.string().min(1), session_id: z.string().min(1) });

function readAccessClaims(token: string) {
  const payload = token.split(".")[1] ?? "";
  try {
    return accessClaims.parse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
  } catch {
    throw new AuthCallFailed("read_claims", 200);
  }
}

/** An Auth call failed. Only the step and status go in the message, never the body. */
class AuthCallFailed extends Error {
  override readonly name = "AuthCallFailed";
  constructor(
    readonly step: string,
    readonly status: number,
  ) {
    super(`Supabase Auth ${step} answered ${status}`);
  }
}

export function createSupabaseSessionMinter(deps: SupabaseSessionMinterDeps): SessionMinter {
  const call = async (
    step: string,
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) => {
    const response = await deps.fetch(`${deps.url}/auth/v1${path}`, {
      method,
      headers: { "content-type": "application/json", apikey: deps.secretKey, ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const json: unknown = await response.json().catch(() => null);
    return { step, status: response.status, ok: response.ok, json };
  };
  /** Parses a 2xx answer; anything else fails with the step and status only. */
  const expectOk = async <T>(
    schema: z.ZodType<T>,
    step: string,
    method: string,
    path: string,
    body?: unknown,
  ) => {
    const answer = await call(step, method, path, body);
    const parsed = answer.ok ? schema.safeParse(answer.json) : null;
    if (!parsed?.success) throw new AuthCallFailed(step, answer.status);
    return parsed.data;
  };

  const storedEmail = (userId: string) =>
    deps.db.asSystem(async (query) => {
      const [row] = await query<{ email: string | null }>(
        "select identity.login_email_of($1) as email",
        [userId],
      );
      return row?.email ?? null;
    });
  const storeEmail = (userId: string, email: string) =>
    deps.db.asSystem((query) => query("select identity.save_login_email($1, $2)", [userId, email]));

  /**
   * A user made before this slice (Supabase phone OTP) with no email: one update. A user who has
   * any email is never changed; mint then refuses and alerts, and Edan looks at it.
   */
  const givePlaceholder = async (userId: string) => {
    if (await storedEmail(userId)) return;
    const user = await expectOk(userBody, "get_user", "GET", `/admin/users/${userId}`);
    if (user.email) return;
    const email = placeholderEmail();
    await expectOk(userBody, "update_user", "PUT", `/admin/users/${userId}`, {
      email,
      email_confirm: true,
    });
    await storeEmail(userId, email);
  };

  const existingUser = async (phone: string) => {
    const [row] = await deps.db.asSystem((query) =>
      query<{ user_id: string | null }>("select identity.user_id_by_phone($1) as user_id", [phone]),
    );
    if (!row?.user_id) throw new AuthCallFailed("find_user", 404);
    await givePlaceholder(row.user_id);
    return row.user_id;
  };

  const phoneRemoved = async (phone: string) => {
    const [row] = await deps.db.asSystem((query) =>
      query<{ removed: boolean }>("select identity.phone_is_removed($1) as removed", [phone]),
    );
    return row?.removed === true;
  };

  const wrap = async <T>(work: () => Promise<T>): Promise<T> => {
    try {
      return await work();
    } catch (error) {
      // Our own short error, never a fetch or zod error that could carry a body.
      const safe = error instanceof AuthCallFailed ? error : new Error("Supabase Auth call failed");
      deps.logger.warn("auth session call failed", {
        step: error instanceof AuthCallFailed ? error.step : "unknown",
      });
      throw authUnavailable(safe);
    }
  };

  return {
    ensurePhoneUser: (phone) =>
      wrap(async () => {
        if (await phoneRemoved(phone)) return null;
        const email = placeholderEmail();
        const created = await call("create_user", "POST", "/admin/users", {
          phone,
          phone_confirm: true,
          email,
          email_confirm: true,
        });
        const user = created.ok ? userBody.safeParse(created.json) : null;
        if (user?.success) {
          await storeEmail(user.data.id, email);
          return user.data.id;
        }
        if (isPhoneTaken(created.status, created.json)) return existingUser(phone);
        throw new AuthCallFailed("create_user", created.status);
      }),

    // Email sign up (B132): a new user every time, the placeholder email only. Supabase never
    // sees the person's email, phone or password.
    ensureEmailUser: () =>
      wrap(async () => {
        const email = placeholderEmail();
        const user = await expectOk(userBody, "create_user", "POST", "/admin/users", {
          email,
          email_confirm: true,
        });
        await storeEmail(user.id, email);
        return user.id;
      }),

    mint: async (userId) => {
      // Supabase issues the session inside verify: from that request on, it may exist.
      let verifySent = false;
      try {
        return await wrap(async (): Promise<MintedSession> => {
          const user = await expectOk(userBody, "get_user", "GET", `/admin/users/${userId}`);
          const stored = await storedEmail(userId);
          // generate_link makes a user for any unknown email (spike j): only mint for the
          // placeholder this API stored for this very user.
          if (!stored || user.email !== stored) {
            deps.errorReporter.capture(
              new Error("session_mint_refused: email is not the placeholder"),
              {
                userId,
                alert: "session_mint_refused",
              },
            );
            throw new AuthCallFailed("check_email", 409);
          }
          const link = await expectOk(linkBody, "generate_link", "POST", "/admin/generate_link", {
            type: "magiclink",
            email: stored,
          });
          verifySent = true;
          const session = await expectOk(sessionBody, "verify", "POST", "/verify", {
            type: "magiclink",
            token_hash: link.hashed_token,
          });
          logMinted(deps.logger, userId);
          return {
            accessToken: session.access_token,
            refreshToken: session.refresh_token,
            expiresAt: new Date(session.expires_at * 1000).toISOString(),
          };
        });
      } catch (error) {
        throw verifySent ? sessionMayExist(error) : error;
      }
    },

    removeUser: (userId) =>
      wrap(async () => {
        const answer = await call("delete_user", "DELETE", `/admin/users/${userId}`);
        // 404: already gone, which is what remove wants.
        if (answer.ok || answer.status === 404) return;
        throw new AuthCallFailed("delete_user", answer.status);
      }),

    refresh: (refreshToken) =>
      wrap(async (): Promise<RefreshedSession | "ended"> => {
        const answer = await call("refresh", "POST", "/token?grant_type=refresh_token", {
          refresh_token: refreshToken,
        });
        // 4xx: unknown, used, revoked or past not_after. 429 and 5xx: retry later (wrap throws
        // 503, the cookie is untouched): GoTrue's per-IP limit is shared by every web user here.
        if (answer.status >= 400 && answer.status < 500 && answer.status !== 429) return "ended";
        const parsed = answer.ok ? sessionBody.safeParse(answer.json) : null;
        if (!parsed?.success) throw new AuthCallFailed("refresh", answer.status);
        const claims = readAccessClaims(parsed.data.access_token);
        return {
          session: {
            accessToken: parsed.data.access_token,
            refreshToken: parsed.data.refresh_token,
            expiresAt: new Date(parsed.data.expires_at * 1000).toISOString(),
          },
          userId: claims.sub,
          sessionId: claims.session_id,
        };
      }),

    logOut: (accessToken) =>
      wrap(async () => {
        const answer = await call("log_out", "POST", "/logout?scope=local", undefined, {
          authorization: `Bearer ${accessToken}`,
        });
        // 401, 403, 404: the session is already gone, which is what log out wants.
        if (answer.ok || [401, 403, 404].includes(answer.status)) return;
        throw new AuthCallFailed("log_out", answer.status);
      }),
  };
}

/** Supabase answers 422 phone_exists (older versions: a "registered" message). */
function isPhoneTaken(status: number, json: unknown): boolean {
  if (status !== 422) return false;
  const body = json as { code?: unknown; error_code?: unknown; msg?: unknown } | null;
  return (
    body?.code === "phone_exists" ||
    body?.error_code === "phone_exists" ||
    (typeof body?.msg === "string" && /phone.*registered/i.test(body.msg))
  );
}
