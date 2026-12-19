// Sign up and forgot password by emailed code (B132, spec 2026-12-15-0510-login-without-sms,
// ADR 0020). The API owns the code and every counter, like the SMS code (B42): only HMACs are
// stored, every answer is the same for a known and an unknown address or name.
import { err, ok, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, type Result } from "@jovi/shared";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import { VendorCallInTransaction } from "../../../platform/outside-transaction";
import type {
  CodeEmailSender,
  EmailCodePurpose,
  EmailCodeRow,
  EmailCodeStore,
  EmailSendCounts,
  LeakedPasswordCheck,
  LimitsHmac,
  LoginSessions,
  MintFailure,
  PasswordHasher,
  UserLoginStore,
} from "./ports";
import { type LoginSession, LoginUnavailable, type RequestScope } from "./sms-codes";

// Abuse and cost guards for everyone, not config (standards/global/config.md, spec choice 2).
export const EMAIL_CODE_TTL_SECONDS = 600;
export const EMAIL_CODE_RESEND_SECONDS = 30;
export const EMAIL_CODE_MAX_WRONG_TRIES = 5;
export const EMAIL_CODES_PER_ADDRESS_PER_HOUR = 5;
export const EMAIL_CODES_PER_IP_PER_HOUR = 20;
/** Per UTC day for all addresses: the Resend free plan sends 100 a day, shared (choice 2). */
export const EMAIL_CODES_PER_DAY = 50;
export const EMAIL_VERIFY_CALLS_PER_IP = 20;
export const EMAIL_VERIFY_WINDOW_MS = 15 * 60 * 1000;
/** The longest window is one day, so older rows are never read again. */
export const EMAIL_CODE_KEEP_MS = 2 * 24 * 60 * 60 * 1000;

const HOUR_MS = 60 * 60 * 1000;
const SENDER_NAME = "Jovi";

export type EmailLimit = "email_per_ip" | "email_per_address" | "email_daily" | "email_resend";
export type RequestEmailCodeError = EmailLimit | "email_unavailable";
export type PasswordRejection = "password_too_short" | "password_too_long" | "password_leaked";
export type EmailCodeVerifyError = "rate_limited" | "code_invalid" | PasswordRejection;

export interface EmailCodeDeps {
  store: EmailCodeStore;
  logins: UserLoginStore;
  email: CodeEmailSender;
  sessions: Pick<LoginSessions, "ensureEmailUser" | "mint" | "removeUser">;
  hasher: PasswordHasher;
  leakedPasswords: LeakedPasswordCheck;
  hmac: LimitsHmac;
  newCode: () => string;
  padding: SendPadding;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/** Until the first real send is timed: about what one email API call takes. */
export const EMAIL_SEND_GUESS_MS = 300;

/**
 * Makes a request that sends nothing take about as long as one that sends (choice 3): an unknown
 * name must not answer faster than a known one. Keeps a running average of real send times.
 */
export interface SendPadding {
  /** Runs one real send and counts how long it took, failed or not. */
  timed<T>(send: () => Promise<T>): Promise<T>;
  /** Waits about as long as a real send takes. */
  wait(): Promise<void>;
}

export function createSendPadding(
  options: { sleep?: (ms: number) => Promise<void>; clock?: () => number } = {},
): SendPadding {
  const sleep =
    options.sleep ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  const clock = options.clock ?? (() => performance.now());
  let average: number | null = null;
  return {
    async timed(send) {
      const start = clock();
      try {
        return await send();
      } finally {
        const took = Math.max(0, clock() - start);
        average = average === null ? took : average * 0.7 + took * 0.3;
      }
    },
    wait: () => sleep(Math.round(average ?? EMAIL_SEND_GUESS_MS)),
  };
}

/** Trimmed and lower case, nothing else folded (no dots, no "+"). */
export const normalEmail = (typed: string) => typed.trim().toLowerCase();

const startOfUtcDay = (now: Date) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

/** The first limit that refuses a request, or null. IP first, so a blocked IP spends nothing. */
function refusedBy(counts: EmailSendCounts, now: Date): EmailLimit | null {
  if (counts.byIp >= EMAIL_CODES_PER_IP_PER_HOUR) return "email_per_ip";
  if (counts.byAddress >= EMAIL_CODES_PER_ADDRESS_PER_HOUR) return "email_per_address";
  if (counts.today >= EMAIL_CODES_PER_DAY) return "email_daily";
  const last = counts.lastToAddressAt?.getTime();
  if (last !== undefined && now.getTime() - last < EMAIL_CODE_RESEND_SECONDS * 1000) {
    return "email_resend";
  }
  return null;
}

const minutes = EMAIL_CODE_TTL_SECONDS / 60;

/** The emails. The subject never holds the code. */
const emails = {
  sign_up: (code: string) => ({
    subject: "Your Jovi code",
    text: `Your Jovi code is ${code}. It expires in ${minutes} minutes.\n\nIf you did not ask for it, you can ignore this email.`,
  }),
  password_reset: (code: string) => ({
    subject: "Your Jovi code",
    text: `Your Jovi code to reset your password is ${code}. It expires in ${minutes} minutes.\n\nIf you did not ask for it, you can ignore this email: your password stays the same.`,
  }),
  alreadyAnAccount: () => ({
    subject: "Your Jovi account",
    text: "Someone asked to make a Jovi account with this email. You already have an account: log in, or reset your password if you forgot it.\n\nIf it was not you, you can ignore this email.",
  }),
};

/** What one request sends: a code for this purpose, a fixed notice, or nothing. */
type Outgoing =
  | { kind: "code"; purpose: EmailCodePurpose; to: string }
  | { kind: "notice"; purpose: EmailCodePurpose; to: string }
  | { kind: "nothing"; purpose: EmailCodePurpose };

/**
 * Counts and stores one request under the limits, then sends. The address key counts every
 * request for it, known or not, so a 429 says nothing about accounts (choice 3).
 */
async function sendUnderLimits(
  deps: EmailCodeDeps,
  addressKey: string,
  outgoing: Outgoing,
  ip: string,
  scope?: RequestScope,
): Promise<Result<void, RequestEmailCodeError>> {
  const logger = scope?.logger ?? deps.logger;
  const where = scope ? { requestId: scope.requestId, route: scope.route } : {};
  const now = new Date();
  const addressHmac = deps.hmac("email", addressKey);
  const ipHmac = deps.hmac("ip", ip);

  const outcome = await deps.store.send(async (tx) => {
    await tx.deleteOld(new Date(now.getTime() - EMAIL_CODE_KEEP_MS));
    const counts = await tx.counts({
      addressHmac,
      ipHmac,
      hourAgo: new Date(now.getTime() - HOUR_MS),
      dayStart: startOfUtcDay(now),
    });
    const limit = refusedBy(counts, now);
    if (limit) return { limit, today: counts.today, code: null };
    // Made only once the limits pass: a refused request spends no randomness.
    const code = outgoing.kind === "code" ? deps.newCode() : null;
    await tx.add({
      purpose: outgoing.purpose,
      addressHmac,
      ipHmac,
      codeHmac: code === null ? null : deps.hmac("code", code),
      createdAt: now,
      expiresAt: new Date(now.getTime() + EMAIL_CODE_TTL_SECONDS * 1000),
    });
    return { limit: null, today: counts.today + 1, code };
  });

  // Refused: nothing was stored or sent.
  if (outcome.limit) return err(outcome.limit);
  if (outcome.today === EMAIL_CODES_PER_DAY) {
    logger.error("email_code_daily_cap_reached", {
      limit: "email_daily",
      cap: EMAIL_CODES_PER_DAY,
    });
    deps.errorReporter.capture(new Error("email_code_daily_cap_reached"), {
      alert: "email_code_daily_cap_reached",
      cap: EMAIL_CODES_PER_DAY,
      ...where,
    });
  }
  if (outgoing.kind === "nothing") {
    await deps.padding.wait();
    return ok(undefined);
  }
  const content =
    outgoing.kind === "code" && outcome.code !== null
      ? emails[outgoing.purpose === "password_reset" ? "password_reset" : "sign_up"](outcome.code)
      : emails.alreadyAnAccount();
  // Only the email port sees the raw address and the code.
  try {
    await deps.padding.timed(() =>
      deps.email.send({ to: outgoing.to, senderName: SENDER_NAME, ...content }),
    );
  } catch (error) {
    if (error instanceof VendorCallInTransaction) throw error;
    // The vendor error may hold the address: log and report a constant, never the error.
    logger.error("email_code_send_failed", {
      code: "email_unavailable",
      ...(scope ? { route: scope.route } : {}),
    });
    deps.errorReporter.capture(new Error("email_code_send_failed"), {
      alert: "email_code_send_failed",
      ...where,
    });
    return err("email_unavailable");
  }
  return ok(undefined);
}

/**
 * A sign up code to a free address; an address that already logs in, or that a removed person
 * had, gets a notice instead (the login email stays unique). Both send one email, so the time
 * taken says nothing about accounts (choice 3).
 */
export const requestSignUpCode =
  (deps: EmailCodeDeps) =>
  async (
    typedEmail: string,
    ip: string,
    scope?: RequestScope,
  ): Promise<Result<void, RequestEmailCodeError>> => {
    const email = normalEmail(typedEmail);
    const known = await deps.logins.emailTaken(email);
    return sendUnderLimits(
      deps,
      email,
      { kind: known ? "notice" : "code", purpose: "sign_up", to: email },
      ip,
      scope,
    );
  };

/** The login email a typed name points to, or null. Usernames come with B37; a phone never. */
async function accountOf(deps: EmailCodeDeps, name: string) {
  const typed = name.trim();
  if (!typed.includes("@")) return { key: typed.toLowerCase(), userId: null };
  const email = normalEmail(typed);
  return { key: email, userId: await deps.logins.userIdByEmail(email) };
}

/** A reset code to the account's login email for a known name; nothing for an unknown one. */
export const requestPasswordReset =
  (deps: EmailCodeDeps) =>
  async (
    name: string,
    ip: string,
    scope?: RequestScope,
  ): Promise<Result<void, RequestEmailCodeError>> => {
    const account = await accountOf(deps, name);
    const outgoing: Outgoing = account.userId
      ? { kind: "code", purpose: "password_reset", to: account.key }
      : { kind: "nothing", purpose: "password_reset" };
    return sendUnderLimits(deps, account.key, outgoing, ip, scope);
  };

/** Length counts characters (code points), not UTF-16 units. */
function passwordRuleBroken(password: string): PasswordRejection | null {
  const length = [...password].length;
  if (length < PASSWORD_MIN_LENGTH) return "password_too_short";
  if (length > PASSWORD_MAX_LENGTH) return "password_too_long";
  return null;
}

/** Compared on the "no live code" path, so it takes as long as a wrong code. */
const NO_CODE_HMAC = "0".repeat(64);
/** Given to addWrongTry on the "no live code" path: same database work, no row has it. */
const NO_CODE_ID = "00000000-0000-0000-0000-000000000000";

const isLive = (row: EmailCodeRow, now: Date): row is EmailCodeRow & { codeHmac: string } =>
  row.codeHmac !== null &&
  !row.usedAt &&
  !row.replacedAt &&
  row.expiresAt.getTime() > now.getTime() &&
  row.wrongTries < EMAIL_CODE_MAX_WRONG_TRIES;

interface Claim {
  id: string;
  at: Date;
}

/**
 * The checks every confirm shares, in the spec's order: the IP's verify limit, then the password
 * rules (leaked lookup fails closed), with no code try spent; then the code is claimed.
 */
async function checkAndClaim(
  deps: EmailCodeDeps,
  input: { purpose: EmailCodePurpose; addressKey: string; code: string; password: string },
  ip: string,
): Promise<Result<Claim, EmailCodeVerifyError>> {
  const now = new Date();
  const ipHmac = deps.hmac("ip", ip);
  const since = new Date(now.getTime() - EMAIL_VERIFY_WINDOW_MS);
  if (!(await deps.store.tryVerifyCall(ipHmac, now, since, EMAIL_VERIFY_CALLS_PER_IP))) {
    return err("rate_limited");
  }
  const broken = passwordRuleBroken(input.password);
  if (broken) return err(broken);
  let leaked: boolean;
  try {
    leaked = await deps.leakedPasswords.isLeaked(input.password);
  } catch (error) {
    if (error instanceof VendorCallInTransaction) throw error;
    // Fail closed: no check, no new password. The port's error holds no password or hash.
    throw new LoginUnavailable("The leaked-password check could not be reached", false, {
      cause: error,
    });
  }
  if (leaked) return err("password_leaked");

  const codeHmac = deps.hmac("code", input.code);
  const claimed = await deps.store.verify(
    input.purpose,
    deps.hmac("email", input.addressKey),
    async (tx) => {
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
    },
  );
  return claimed ? ok({ id: claimed, at: now }) : err("code_invalid");
}

/**
 * Mints for a user after a claim. Failing before Supabase may have issued the session releases
 * the code (503, the person retries); after, it stays spent (B150).
 */
async function mintAfterClaim(
  deps: EmailCodeDeps,
  logger: Logger,
  claim: Claim,
  userId: () => Promise<string>,
): Promise<{ userId: string; session: LoginSession }> {
  const unavailable = (error: unknown, mayExist: boolean) =>
    new LoginUnavailable("Supabase Auth could not make the session", mayExist, { cause: error });
  try {
    let id: string;
    try {
      id = await userId();
    } catch (error) {
      throw unavailable(error, false);
    }
    try {
      return { userId: id, session: await deps.sessions.mint(id) };
    } catch (error) {
      throw unavailable(error, (error as MintFailure | null)?.sessionMayExist === true);
    }
  } catch (error) {
    if (error instanceof LoginUnavailable && error.sessionMayExist) {
      logger.warn("email_code_kept_spent", { code: "auth_unavailable" });
    } else {
      await deps.store.release(claim.id, claim.at);
    }
    throw error;
  }
}

export interface SignUpInput {
  email: string;
  code: string;
  password: string;
  name: string;
  /** E.164 contact phone, or undefined. */
  phone?: string | undefined;
}

/**
 * A Supabase user that sign up made but saved no account for is deleted, with its session: else
 * it stays in auth.users with no person. A failed delete is reported with the id to clean by hand.
 */
async function removeOrphan(deps: EmailCodeDeps, logger: Logger, userId: string) {
  try {
    await deps.sessions.removeUser(userId);
    logger.warn("email_sign_up_user_removed", { userId });
  } catch {
    logger.error("email_sign_up_user_not_removed", { userId, code: "auth_unavailable" });
    deps.errorReporter.capture(new Error("email_sign_up_user_not_removed"), {
      alert: "email_sign_up_user_not_removed",
      userId,
    });
  }
}

/**
 * Makes the account: password rules, the `sign_up` code, then a Supabase user with only a
 * placeholder email, a session, and last the person and their login in one transaction.
 */
export const signUp =
  (deps: EmailCodeDeps) =>
  async (
    input: SignUpInput,
    ip: string,
    scope?: RequestScope,
  ): Promise<Result<{ session: LoginSession }, EmailCodeVerifyError>> => {
    const logger = scope?.logger ?? deps.logger;
    const email = normalEmail(input.email);
    const claim = await checkAndClaim(
      deps,
      { purpose: "sign_up", addressKey: email, code: input.code, password: input.password },
      ip,
    );
    if (!claim.ok) return claim;
    // The address got an account after its code was sent: nothing is made, the code stays spent.
    if (await deps.logins.emailTaken(email)) return err("code_invalid");
    const passwordHash = await deps.hasher.hash(input.password);
    let made: string | null = null;
    try {
      const minted = await mintAfterClaim(deps, logger, claim.value, async () => {
        made = await deps.sessions.ensureEmailUser();
        return made;
      });
      // No person and login rows, no session (B229): a throw keeps the code spent.
      const saved = await deps.logins.createAccount({
        userId: minted.userId,
        email,
        passwordHash,
        name: input.name.trim(),
        phone: input.phone ?? null,
      });
      if (saved === "taken") {
        await removeOrphan(deps, logger, minted.userId);
        return err("code_invalid");
      }
      return ok({ session: minted.session });
    } catch (error) {
      if (made !== null) await removeOrphan(deps, logger, made);
      throw error;
    }
  };

export interface ConfirmResetInput {
  name: string;
  code: string;
  password: string;
}

/**
 * Saves a new password with the `password_reset` code, then answers a session: no session is made
 * for a password that was not saved. A failed mint keeps the saved password and frees the code.
 */
export const confirmPasswordReset =
  (deps: EmailCodeDeps) =>
  async (
    input: ConfirmResetInput,
    ip: string,
    scope?: RequestScope,
  ): Promise<Result<{ session: LoginSession }, EmailCodeVerifyError>> => {
    const logger = scope?.logger ?? deps.logger;
    const account = await accountOf(deps, input.name);
    const claim = await checkAndClaim(
      deps,
      {
        purpose: "password_reset",
        addressKey: account.key,
        code: input.code,
        password: input.password,
      },
      ip,
    );
    if (!claim.ok) return claim;
    // Looked up again after the claim: the person may have been removed meanwhile.
    const userId = await deps.logins.userIdByEmail(account.key);
    if (!userId) return err("code_invalid");
    const passwordHash = await deps.hasher.hash(input.password);
    if (!(await deps.logins.savePassword(userId, passwordHash))) return err("code_invalid");
    const minted = await mintAfterClaim(deps, logger, claim.value, async () => userId);
    return ok({ session: minted.session });
  };
