// HTTP side of SMS code login (spec 2026-12-14-2030-sms-code-limits). Public: no caller yet.
import { sendSmsCode as sendSmsCodeRoute, verifySmsCode as verifySmsCodeRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { routePath } from "hono/route";
import { AppError, rateLimited } from "../../../../platform/errors";
import { type AppEnv, addressForLimits, clientIp, mountRoute } from "../../../../platform/http";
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
  /** The caller's address as the limits count it (an IPv6 /64 is one caller). */
  const limitAddress = (c: Parameters<typeof clientIp>[0]) =>
    addressForLimits(clientIp(c, deps.trustedProxyCount));

  mountRoute(app, sendSmsCodeRoute, async ({ body, c }) => {
    const result = await deps.sendSmsCode(body.phone, limitAddress(c), {
      logger: c.get("logger"),
      requestId: c.get("requestId"),
      route: routePath(c, -1),
    });
    if (result.ok) {
      return {
        resendAfterSeconds: SMS_CODE_RESEND_SECONDS,
        expiresInSeconds: SMS_CODE_TTL_SECONDS,
      };
    }
    // Logged and reported in sendSmsCode with no vendor text, so no cause here.
    if (result.error === "sms_unavailable") {
      throw new AppError({
        kind: "unavailable",
        code: "sms_unavailable",
        message: "The text could not be sent. Ask again in 30 seconds",
        reported: true,
      });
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
    const ip = limitAddress(c);
    try {
      const result = await deps.verifySmsCode(body.phone, body.code, ip, body.deviceId);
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
