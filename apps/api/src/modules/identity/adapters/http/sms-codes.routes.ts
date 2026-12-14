// HTTP side of SMS code login (spec 2026-12-14-2030-sms-code-limits). Public: no caller yet.
import { sendSmsCode as sendSmsCodeRoute, verifySmsCode as verifySmsCodeRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, rateLimited } from "../../../../platform/errors";
import { type AppEnv, clientIp, mountRoute } from "../../../../platform/http";
import {
  LoginUnavailable,
  SMS_CODE_RESEND_SECONDS,
  SMS_CODE_TTL_SECONDS,
  type sendSmsCode,
  type verifySmsCode,
} from "../../application/sms-codes";

export interface SmsCodeRouteDeps {
  sendSmsCode: ReturnType<typeof sendSmsCode>;
  verifySmsCode: ReturnType<typeof verifySmsCode>;
  trustedProxyCount: number;
}

/** One answer for wrong, expired, used, replaced, out of tries or never sent. */
const codeInvalid = () =>
  new AppError({
    kind: "unprocessable",
    code: "code_invalid",
    message: "The code is wrong or expired. Ask for a new code",
  });

export function mountSmsCodeRoutes(app: Hono<AppEnv>, deps: SmsCodeRouteDeps) {
  mountRoute(app, sendSmsCodeRoute, async ({ body, c }) => {
    const result = await deps.sendSmsCode(body.phone, clientIp(c, deps.trustedProxyCount));
    if (result.ok) {
      return {
        resendAfterSeconds: SMS_CODE_RESEND_SECONDS,
        expiresInSeconds: SMS_CODE_TTL_SECONDS,
      };
    }
    // The log line names the limit (error handler), never the phone, address or code.
    if (result.error !== "sms_resend") throw rateLimited(result.error);
    throw new AppError({
      kind: "rate_limited",
      code: "resend_too_soon",
      message: "Wait a few seconds before you ask for a new code",
      limit: result.error,
    });
  });

  mountRoute(app, verifySmsCodeRoute, async ({ body, c }) => {
    const ip = clientIp(c, deps.trustedProxyCount);
    try {
      const result = await deps.verifySmsCode(body.phone, body.code, ip);
      if (result.ok) return result.value;
      if (result.error === "rate_limited") throw rateLimited("sms_verify_per_ip");
      throw codeInvalid();
    } catch (error) {
      if (!(error instanceof LoginUnavailable)) throw error;
      throw new AppError({
        kind: "unavailable",
        code: "auth_unavailable",
        message: "Sign-in could not finish. Try again",
        cause: error,
      });
    }
  });
}
