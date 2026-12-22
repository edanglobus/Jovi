// SMS code login with limits (spec 2026-12-14-2030-sms-code-limits, ADR 0015). The API owns the
// code and every counter; a right code becomes a normal Supabase session.
import { err, ok, PRODUCT_NAME, type Result } from "@jovi/shared";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import { VendorCallInTransaction } from "../../../platform/outside-transaction";
import { deviceHmacOf } from "./device-hmac";
import type {
  LimitsHmac,
  LoginSessions,
  MintFailure,
  SendCounts,
  SmsCodeRow,
  SmsCodeStore,
  SmsSender,
} from "./ports";

// Abuse and cost guards for everyone, not plan rows or config (standards/global/config.md).
export const SMS_CODE_TTL_SECONDS = 600;
export const SMS_CODE_RESEND_SECONDS = 30;
export const SMS_CODE_MAX_WRONG_TRIES = 5;
export const SMS_CODES_PER_PHONE_PER_HOUR = 5;
export const SMS_CODES_PER_IP_PER_HOUR = 20;
/** Per UTC day for all phones. Edan raises it by hand (login spec trade-off 3). */
export const SMS_CODES_PER_DAY = 500;
export const SMS_VERIFY_CALLS_PER_IP = 20;
export const SMS_VERIFY_WINDOW_MS = 15 * 60 * 1000;
/** The longest window is one day, so older rows are never read again. */
export const SMS_CODE_KEEP_MS = 2 * 24 * 60 * 60 * 1000;

const HOUR_MS = 60 * 60 * 1000;

export type SmsLimit = "sms_per_ip" | "sms_per_phone" | "sms_daily" | "sms_resend";
/** The SMS provider threw: the code stays stored and counted (lost send accepted, B151). */
export type SendSmsCodeError = SmsLimit | "sms_unavailable";
export type VerifySmsCodeError = "code_invalid" | "rate_limited";
export type LoginSession = Awaited<ReturnType<LoginSessions["mint"]>>;

/**
 * Supabase Auth failed while the code was checked. The code is released (the person may retry)
 * unless the session may already exist, then it stays spent (B150).
 */
export class LoginUnavailable extends Error {
  override readonly name = "LoginUnavailable";
  constructor(
    message: string,
    readonly sessionMayExist: boolean,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

export interface SmsCodeDeps {
  store: SmsCodeStore;
  sms: SmsSender;
  /** Code login only mints; refresh and log out are the web session's (B118). */
  sessions: Pick<LoginSessions, "ensurePhoneUser" | "mint">;
  hmac: LimitsHmac;
  newCode: () => string;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/** The request a send runs in, so its log line and report carry requestId and route
 * (standards logging.md). Left out by callers with no request. */
export interface RequestScope {
  logger: Logger;
  requestId: string;
  route: string;
}

const smsText = (code: string) =>
  `Your ${PRODUCT_NAME} code is ${code}. It expires in ${SMS_CODE_TTL_SECONDS / 60} minutes.`;

const startOfUtcDay = (now: Date) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

/** The first limit that refuses a send, or null. Address first, so a blocked address never
 * spends a phone's sends. */
function refusedBy(counts: SendCounts, now: Date): SmsLimit | null {
  if (counts.byIp >= SMS_CODES_PER_IP_PER_HOUR) return "sms_per_ip";
  if (counts.byPhone >= SMS_CODES_PER_PHONE_PER_HOUR) return "sms_per_phone";
  if (counts.today >= SMS_CODES_PER_DAY) return "sms_daily";
  const last = counts.lastToPhoneAt?.getTime();
  if (last !== undefined && now.getTime() - last < SMS_CODE_RESEND_SECONDS * 1000) {
    return "sms_resend";
  }
  return null;
}

/** Sends a code to an E.164 phone. No account lookup, so every phone gets the same answer. */
export const sendSmsCode =
  (deps: SmsCodeDeps) =>
  async (
    phone: string,
    ip: string,
    scope?: RequestScope,
  ): Promise<Result<void, SendSmsCodeError>> => {
    const logger = scope?.logger ?? deps.logger;
    const where = scope ? { requestId: scope.requestId, route: scope.route } : {};
    const now = new Date();
    const phoneHmac = deps.hmac("phone", phone);
    const ipHmac = deps.hmac("ip", ip);
    const code = deps.newCode();

    const outcome = await deps.store.send(async (tx) => {
      await tx.deleteOld(new Date(now.getTime() - SMS_CODE_KEEP_MS));
      const counts = await tx.counts({
        phoneHmac,
        ipHmac,
        hourAgo: new Date(now.getTime() - HOUR_MS),
        dayStart: startOfUtcDay(now),
      });
      const limit = refusedBy(counts, now);
      if (limit) return { limit, today: counts.today };
      await tx.add({
        phoneHmac,
        ipHmac,
        codeHmac: deps.hmac("code", code),
        createdAt: now,
        expiresAt: new Date(now.getTime() + SMS_CODE_TTL_SECONDS * 1000),
      });
      return { limit: null, today: counts.today + 1 };
    });

    // Refused: nothing was sent or stored.
    if (outcome.limit) return err(outcome.limit);
    if (outcome.today === SMS_CODES_PER_DAY) {
      logger.error("sms_daily_cap_reached", { limit: "sms_daily", cap: SMS_CODES_PER_DAY });
      deps.errorReporter.capture(new Error("sms_daily_cap_reached"), {
        alert: "sms_daily_cap_reached",
        cap: SMS_CODES_PER_DAY,
        ...where,
      });
    }
    // Only the SMS port sees the raw phone and the code.
    try {
      await deps.sms.send({ to: phone, body: smsText(code) });
    } catch (error) {
      // A call inside a transaction is our bug, not an outage: let the error handler report it.
      if (error instanceof VendorCallInTransaction) throw error;
      // The vendor error may hold the phone: log and report a constant, never the error.
      logger.error("sms_send_failed", {
        code: "sms_unavailable",
        ...(scope ? { route: scope.route } : {}),
      });
      deps.errorReporter.capture(new Error("sms_send_failed"), {
        alert: "sms_send_failed",
        ...where,
      });
      return err("sms_unavailable");
    }
    return ok(undefined);
  };

/** Compared on the "no live code" path, so it takes as long as a wrong code. */
const NO_CODE_HMAC = "0".repeat(64);
/** Given to addWrongTry on the "no live code" path: same database work, no row has it (B150). */
const NO_CODE_ID = "00000000-0000-0000-0000-000000000000";

const isLive = (row: SmsCodeRow, now: Date) =>
  !row.usedAt &&
  !row.replacedAt &&
  row.expiresAt.getTime() > now.getTime() &&
  row.wrongTries < SMS_CODE_MAX_WRONG_TRIES;

/**
 * Checks the phone's newest code. A right code is claimed (marked used) in a short transaction,
 * then the session is minted with no row lock or connection held. If minting fails before the
 * session could exist the claim is released (503, the person retries); after, it stays spent.
 */
export const verifySmsCode =
  (deps: SmsCodeDeps) =>
  async (
    phone: string,
    code: string,
    ip: string,
    /** The install's random id (B262); only its HMAC is kept. */
    deviceId?: string,
  ): Promise<Result<{ session: LoginSession }, VerifySmsCodeError>> => {
    const now = new Date();
    const ipHmac = deps.hmac("ip", ip);
    const since = new Date(now.getTime() - SMS_VERIFY_WINDOW_MS);
    if (!(await deps.store.tryVerifyCall(ipHmac, now, since, SMS_VERIFY_CALLS_PER_IP))) {
      return err("rate_limited");
    }
    const codeHmac = deps.hmac("code", code);

    const claimed = await deps.store.verify(deps.hmac("phone", phone), async (tx) => {
      const row = await tx.newest();
      if (!row || !isLive(row, now)) {
        deps.hmac.same(NO_CODE_HMAC, codeHmac);
        await tx.addWrongTry(NO_CODE_ID);
        return null;
      }
      if (!deps.hmac.same(row.codeHmac, codeHmac)) {
        await tx.addWrongTry(row.id);
        return null;
      }
      // The row lock makes this claim single-use: a second right try now sees a used code.
      await tx.markUsed(row.id, now);
      return row.id;
    });
    if (!claimed) return err("code_invalid");

    let minted: Minted | null;
    try {
      minted = await mintFor(deps.sessions, phone);
    } catch (error) {
      // Releasing after Supabase may have issued a session would let the code mint a second one.
      if (error instanceof LoginUnavailable && error.sessionMayExist) {
        deps.logger.warn("sms_code_kept_spent", { code: "auth_unavailable" });
      } else {
        await deps.store.release(claimed, now);
      }
      throw error;
    }
    // A removed person (Edan, issue #130): no session, the same answer as a wrong code, and the
    // code stays spent.
    if (!minted) return err("code_invalid");
    // No login row, no session (B229). A failed write throws: the code stays spent and nobody
    // gets the tokens of the session Supabase made.
    await deps.store.recordLogin(minted.userId, "sms_code", deviceHmacOf(deps.hmac, deviceId));
    return ok({ session: minted.session });
  };

interface Minted {
  userId: string;
  session: LoginSession;
}

async function mintFor(sessions: SmsCodeDeps["sessions"], phone: string): Promise<Minted | null> {
  const unavailable = (error: unknown, mayExist: boolean) =>
    new LoginUnavailable("Supabase Auth could not make the session", mayExist, { cause: error });
  let userId: string | null;
  try {
    // The user is looked up only after a right code, so a wrong one says nothing about them.
    userId = await sessions.ensurePhoneUser(phone);
  } catch (error) {
    // No session is issued before mint, so a mark here is ignored.
    throw unavailable(error, false);
  }
  if (!userId) return null;
  try {
    return { userId, session: await sessions.mint(userId) };
  } catch (error) {
    throw unavailable(error, (error as MintFailure | null)?.sessionMayExist === true);
  }
}
