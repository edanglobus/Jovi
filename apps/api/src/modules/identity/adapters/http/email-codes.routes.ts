// HTTP side of sign up and forgot password by emailed code (B132, spec
// 2026-12-15-0510-login-without-sms). Public: no caller yet.
import {
  confirmPasswordReset as confirmPasswordResetRoute,
  requestPasswordReset as requestPasswordResetRoute,
  sendSignUpCode as sendSignUpCodeRoute,
  signUp as signUpRoute,
} from "@jovi/shared";
import type { Context, Hono } from "hono";
import { routePath } from "hono/route";
import { AppError, rateLimited } from "../../../../platform/errors";
import { type AppEnv, addressForLimits, clientIp, mountRoute } from "../../../../platform/http";
import {
  type confirmPasswordReset,
  EMAIL_CODE_RESEND_SECONDS,
  EMAIL_CODE_TTL_SECONDS,
  type EmailCodeVerifyError,
  type PasswordRejection,
  PasswordSavedNoSession,
  type RequestEmailCodeError,
  type requestPasswordReset,
  type requestSignUpCode,
  type SignUpCodeError,
  type signUp,
} from "../../application/email-codes";
import { LoginUnavailable } from "../../application/sms-codes";

export interface EmailCodeRouteDeps {
  requestSignUpCode: ReturnType<typeof requestSignUpCode>;
  signUp: ReturnType<typeof signUp>;
  requestPasswordReset: ReturnType<typeof requestPasswordReset>;
  confirmPasswordReset: ReturnType<typeof confirmPasswordReset>;
  trustedProxyCount: number;
}

export const codeSent = {
  resendAfterSeconds: EMAIL_CODE_RESEND_SECONDS,
  expiresInSeconds: EMAIL_CODE_TTL_SECONDS,
};

const passwordReasons: Record<PasswordRejection, string> = {
  password_too_short: "Use at least 10 characters",
  password_too_long: "Use at most 128 characters",
  password_leaked: "This password is on a list of leaked passwords. Choose another one",
};

/** The code request errors: one answer each, the same for every address and name. */
export function sendError(error: RequestEmailCodeError): AppError {
  // Logged and reported where it happened with no vendor text, so no cause here.
  if (error === "email_unavailable") {
    return new AppError({
      kind: "unavailable",
      code: "email_unavailable",
      message: "The email could not be sent. Ask again in 30 seconds",
      reported: true,
    });
  }
  // The log line names the limit (error handler), never the address, IP or code.
  if (error !== "email_resend") return rateLimited(error);
  return new AppError({
    kind: "rate_limited",
    code: "resend_too_soon",
    message: "Wait a few seconds before you ask for a new code",
    limit: error,
  });
}

/** The confirm errors: one `code_invalid` for wrong, expired, used, replaced or never sent. */
export function verifyError(error: EmailCodeVerifyError): AppError {
  if (error === "rate_limited") return rateLimited("email_verify_per_ip");
  if (error === "code_invalid") {
    return new AppError({
      kind: "unprocessable",
      code: "code_invalid",
      message: "The code is wrong or expired. Ask for a new code",
    });
  }
  return passwordRejected(error);
}

const passwordRejected = (error: PasswordRejection) =>
  new AppError({
    kind: "unprocessable",
    code: "password_rejected",
    message: passwordReasons[error],
    details: [{ path: "password", message: error.replace("password_", "") }],
  });

const isRejection = (error: string): error is PasswordRejection => error in passwordReasons;

/** The sign up code errors: the password's, then the ones of every code request. */
function signUpCodeError(error: SignUpCodeError): AppError {
  if (error === "password_check_per_ip") return rateLimited(error);
  return isRejection(error) ? passwordRejected(error) : sendError(error);
}

/** Supabase Auth or the leaked-password check failed: the code is not spent, try again. */
export async function orUnavailable<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof LoginUnavailable)) throw error;
    throw new AppError({
      kind: "unavailable",
      code: "auth_unavailable",
      message: "Sign-in could not finish. Try again",
      cause: error,
      showMessage: true,
    });
  }
}

/** After the save "try again" would be wrong: the old password is gone (B744). */
function passwordSaved(error: unknown): never {
  if (!(error instanceof PasswordSavedNoSession)) throw error;
  throw new AppError({
    kind: "unavailable",
    code: "password_saved",
    message: "Your password is saved, but we couldn't log you in. Log in with it",
    cause: error,
    showMessage: true,
  });
}

export function mountEmailCodeRoutes(app: Hono<AppEnv>, deps: EmailCodeRouteDeps) {
  /** The caller's address as the limits count it (an IPv6 /64 is one caller). */
  const limitAddress = (c: Context<AppEnv>) =>
    addressForLimits(clientIp(c, deps.trustedProxyCount));
  const scopeOf = (c: Context<AppEnv>) => ({
    logger: c.get("logger"),
    requestId: c.get("requestId"),
    route: routePath(c, -1),
  });

  mountRoute(app, sendSignUpCodeRoute, async ({ body, c }) => {
    const result = await orUnavailable(() =>
      deps.requestSignUpCode(body.email, limitAddress(c), scopeOf(c), body.password),
    );
    if (!result.ok) throw signUpCodeError(result.error);
    return codeSent;
  });

  mountRoute(app, signUpRoute, async ({ body, c }) => {
    const result = await orUnavailable(() => deps.signUp(body, limitAddress(c), scopeOf(c)));
    if (!result.ok) throw verifyError(result.error);
    return result.value;
  });

  mountRoute(app, requestPasswordResetRoute, async ({ body, c }) => {
    const result = await deps.requestPasswordReset(body.name, limitAddress(c), scopeOf(c));
    if (!result.ok) throw sendError(result.error);
    return codeSent;
  });

  mountRoute(app, confirmPasswordResetRoute, async ({ body, c }) => {
    const result = await orUnavailable(() =>
      deps.confirmPasswordReset(body, limitAddress(c), scopeOf(c)).catch(passwordSaved),
    );
    if (!result.ok) throw verifyError(result.error);
    return result.value;
  });
}
