import { AppError } from "../../platform/errors";
import type { Logger } from "../../platform/logger";
import type { SessionMinter } from "./port";

/** Sign-in could not finish; the code is not spent, so the person may retry. */
export const authUnavailable = (cause?: unknown) =>
  new AppError({
    kind: "unavailable",
    code: "auth_unavailable",
    message: "Sign-in could not finish. Try again",
    cause,
  });

/** Marks a mint error sent after the session issue request: Supabase may have made it (B150).
 * Fails closed: any other error is wrapped first, so the mark is never lost. */
export const sessionMayExist = (error: unknown) =>
  Object.assign(error instanceof AppError ? error : authUnavailable(error), {
    sessionMayExist: true as const,
  });

/** Deny by default: no Supabase url or secret key, so no session can be made (503). */
export const unavailableSessionMinter: SessionMinter = {
  ensurePhoneUser: async () => {
    throw authUnavailable();
  },
  ensureEmailUser: async () => {
    throw authUnavailable();
  },
  mint: async () => {
    throw authUnavailable();
  },
  removeUser: async () => {
    throw authUnavailable();
  },
  refresh: async () => {
    throw authUnavailable();
  },
  logOut: async () => {
    throw authUnavailable();
  },
};

/** The one log line per session: who and how, nothing else personal. */
export const logMinted = (logger: Logger, userId: string) =>
  logger.info("session.minted", { userId, method: "sms_code" });
