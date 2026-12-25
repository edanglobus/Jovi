// HTTP side of password login and Me > Login & security (B37, specs 2026-12-13-0840-login and
// 2026-12-15-0510-login-without-sms). Log in is public; the Me routes are the caller's own.
// Wrong, unknown and locked all answer one 422 `login_failed`: a 401 would sign the app out.
import {
  changePassword as changePasswordRoute,
  confirmEmailChange as confirmEmailChangeRoute,
  getMyLogin as getMyLoginRoute,
  logInWithPassword as logInWithPasswordRoute,
  requestEmailChange as requestEmailChangeRoute,
  setUsername as setUsernameRoute,
} from "@jovi/shared";
import type { Context, Hono } from "hono";
import { routePath } from "hono/route";
import { AppError, conflict, notFound, rateLimited } from "../../../../platform/errors";
import { type AppEnv, addressForLimits, clientIp, mountRoute } from "../../../../platform/http";
import type {
  changePassword,
  confirmEmailChange,
  getMyLogin,
  logInWithPassword,
  requestEmailChange,
  setUsername,
} from "../../application/password-logins";
import { codeSent, orUnavailable, sendError, verifyError } from "./email-codes.routes";

export interface PasswordLoginRouteDeps {
  logInWithPassword: ReturnType<typeof logInWithPassword>;
  getMyLogin: ReturnType<typeof getMyLogin>;
  changePassword: ReturnType<typeof changePassword>;
  requestEmailChange: ReturnType<typeof requestEmailChange>;
  confirmEmailChange: ReturnType<typeof confirmEmailChange>;
  setUsername: ReturnType<typeof setUsername>;
  trustedProxyCount: number;
}

/** One answer for a wrong, unknown or locked name. Never says "locked" (choice 4). */
const loginFailed = () =>
  new AppError({
    kind: "unprocessable",
    code: "login_failed",
    message: "The name or password is wrong. Try again, or tap Forgot password",
  });

/** The errors every password check shares. A gone login answers like a wrong password. */
function loginError(error: PasswordCheckError): AppError {
  return error === "rate_limited" ? rateLimited("login_per_ip") : loginFailed();
}

type PasswordCheckError = "login_failed" | "rate_limited" | "login_gone";

/** Splits a password check's errors from the rest, so the rest keep their own type. */
const isLoginError = <E extends string>(
  error: E | PasswordCheckError,
): error is PasswordCheckError =>
  error === "login_failed" || error === "rate_limited" || error === "login_gone";

export function mountPasswordLoginRoutes(app: Hono<AppEnv>, deps: PasswordLoginRouteDeps) {
  /** The caller's address as the limits count it (an IPv6 /64 is one caller). */
  const limitAddress = (c: Context<AppEnv>) =>
    addressForLimits(clientIp(c, deps.trustedProxyCount));
  const scopeOf = (c: Context<AppEnv>) => ({
    logger: c.get("logger"),
    requestId: c.get("requestId"),
    route: routePath(c, -1),
  });

  mountRoute(app, logInWithPasswordRoute, async ({ body, c }) => {
    const result = await orUnavailable(() => deps.logInWithPassword(body, limitAddress(c)));
    if (!result.ok) throw loginError(result.error);
    return result.value;
  });

  mountRoute(app, getMyLoginRoute, async ({ caller }) => {
    const login = await deps.getMyLogin(caller.userId);
    if (!login) throw notFound("login_not_found", "This account has no login email yet");
    return login;
  });

  mountRoute(app, changePasswordRoute, async ({ caller, body, c }) => {
    const result = await orUnavailable(() => deps.changePassword(caller, body, limitAddress(c)));
    if (result.ok) return;
    if (isLoginError(result.error)) throw loginError(result.error);
    throw verifyError(result.error);
  });

  mountRoute(app, requestEmailChangeRoute, async ({ caller, body, c }) => {
    const result = await deps.requestEmailChange(caller, body, limitAddress(c), scopeOf(c));
    if (result.ok) return codeSent;
    if (result.error === "email_change_per_user") {
      throw rateLimited(result.error, result.retryAfterSeconds);
    }
    if (isLoginError(result.error)) throw loginError(result.error);
    throw sendError(result.error);
  });

  mountRoute(app, confirmEmailChangeRoute, async ({ caller, body, c }) => {
    const result = await deps.confirmEmailChange(caller, body, limitAddress(c), scopeOf(c));
    if (!result.ok) throw verifyError(result.error);
    return result.value;
  });

  mountRoute(app, setUsernameRoute, async ({ caller, body, c }) => {
    const result = await deps.setUsername(caller, body, limitAddress(c));
    if (result.ok) return result.value;
    if (result.error === "username_taken") {
      throw conflict("username_taken", "Someone has or had this username. Pick another");
    }
    if (result.error === "username_rate_limited") throw rateLimited("username_per_user");
    throw loginError(result.error);
  });
}
