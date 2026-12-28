// Sign up and forgot password by emailed code (B132, spec 2026-12-15-0510-login-without-sms,
// ADR 0020). The API owns the code and every counter, like the SMS code (B42): only HMACs are
// stored, every answer is the same for a known and an unknown address or name.
import {
  err,
  ok,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PRODUCT_NAME,
  type Result,
  usernameSchema,
} from "@jovi/shared";
import { EMAIL_CODES_PER_DAY } from "../../../platform/email-cap";
import { emailFailReason, type SafeEmailFailReason } from "../../../platform/email-failure";
import { emailCode, emailLine, emailNote, emailPage } from "../../../platform/email-html";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import { VendorCallInTransaction } from "../../../platform/outside-transaction";
import type { RateLimits } from "../../../platform/rate-limit";
import { deviceHmacOf } from "./device-hmac";
import type {
  CodeEmailSender,
  EmailCodePurpose,
  EmailCodeRow,
  EmailCodeStore,
  EmailSendCounts,
  EmailVerifyTx,
  LeakedPasswordCheck,
  LimitsHmac,
  LoginAttemptStore,
  LoginSessions,
  MintFailure,
  PasswordHasher,
  UserLoginStore,
} from "./ports";
import { type LoginSession, LoginUnavailable, type RequestScope } from "./sms-codes";

// Abuse and cost guards for everyone, not config (standards/global/config.md, spec choice 2).
export const EMAIL_CODE_TTL_SECONDS = 600;
/** The resend wait and the address cap count per purpose, the IP and day caps all codes (B411). */
export const EMAIL_CODE_RESEND_SECONDS = 30;
export const EMAIL_CODE_MAX_WRONG_TRIES = 5;
export const EMAIL_CODES_PER_ADDRESS_PER_HOUR = 5;
export const EMAIL_CODES_PER_IP_PER_HOUR = 20;
export const EMAIL_VERIFY_CALLS_PER_IP = 20;
export const EMAIL_VERIFY_WINDOW_MS = 15 * 60 * 1000;
/** Leaked checks before a code, per IP. Apart from the verify calls, so they never use those up. */
export const PASSWORD_CHECKS_PER_IP = 20;
/**
 * How long a reset (B468) or an email change (B510) takes from when it is stored to its answer,
 * whether an email goes out or not. Longer than a normal send, so the email is out before it.
 */
export const HIDDEN_SEND_ANSWER_MS = 2000;
/** The longest window is one day, so older rows are never read again. */
export const EMAIL_CODE_KEEP_MS = 2 * 24 * 60 * 60 * 1000;

const HOUR_MS = 60 * 60 * 1000;
const SENDER_NAME = PRODUCT_NAME;

export type EmailLimit = "email_per_ip" | "email_per_address" | "email_daily" | "email_resend";
export type RequestEmailCodeError = EmailLimit | "email_unavailable";
export type SignUpCodeError = RequestEmailCodeError | "password_check_per_ip" | PasswordRejection;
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
  /** The password lockout (B37): a reset clears it for the account's names. */
  attempts: LoginAttemptStore;
  newCode: () => string;
  rateLimits: RateLimits;
  logger: Logger;
  errorReporter: ErrorReporter;
}

type Sleep = (ms: number) => Promise<void>;
export const realSleep: Sleep = (ms) => new Promise((done) => setTimeout(done, ms));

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

/** `after`: what stands under the code. The html shows the code alone in its element. */
const codeEmail = (code: string, title: string, text: string, ...after: string[]) => ({
  subject: `Your ${PRODUCT_NAME} code`,
  text: [text, ...after].join("\n\n"),
  html: fromUs(
    title,
    emailLine(`This code expires in ${minutes} minutes. Never share it.`) + emailCode(code),
    after,
  ),
});

const fromUs = (title: string, body: string, after: string[]) =>
  emailPage({
    from: { name: PRODUCT_NAME },
    title,
    body: body + after.map(emailNote).join(""),
    footer: `Sent by ${PRODUCT_NAME}`,
  });

const already = `Someone asked to make a ${PRODUCT_NAME} account with this email. You already have an account: log in, or reset your password if you forgot it.`;
const notYou = "If it was not you, you can ignore this email.";

/** The emails. The subject never holds the code. */
const emails = {
  sign_up: (code: string) =>
    codeEmail(
      code,
      `Welcome to ${PRODUCT_NAME}`,
      `Your ${PRODUCT_NAME} code is ${code}. It expires in ${minutes} minutes.`,
      "If you did not ask for it, you can ignore this email.",
    ),
  email_change: (code: string) =>
    codeEmail(
      code,
      "Make this your login email",
      `Your ${PRODUCT_NAME} code to make this your login email is ${code}. It expires in ${minutes} minutes.`,
      "If you did not ask for it, you can ignore this email.",
    ),
  password_reset: (code: string) =>
    codeEmail(
      code,
      "Reset your password",
      `Your ${PRODUCT_NAME} code to reset your password is ${code}. It expires in ${minutes} minutes.`,
      "If you did not ask for it, you can ignore this email: your password stays the same.",
    ),
  account_delete: (code: string) =>
    codeEmail(
      code,
      "Delete your account",
      `Your ${PRODUCT_NAME} code to delete your account is ${code}. It expires in ${minutes} minutes. Never share this code.`,
      "A business where you are the only owner closes too.",
      "If you did not ask for it, someone may be logged in as you: change your password.",
    ),
  alreadyAnAccount: () => ({
    subject: `Your ${PRODUCT_NAME} account`,
    text: `${already}\n\n${notYou}`,
    html: fromUs("You already have an account", emailLine(already), [notYou]),
  }),
};

/**
 * What one request sends: a code for this purpose, a fixed notice, or nothing. `userId` binds an
 * email change (B37) or account delete (B391) code to the person who asked.
 */
export type Outgoing = (
  | { kind: "code"; purpose: EmailCodePurpose; to: string }
  | { kind: "notice"; purpose: EmailCodePurpose; to: string }
  | { kind: "nothing"; purpose: EmailCodePurpose }
) & { userId?: string };

type SendDeps = Pick<
  EmailCodeDeps,
  "store" | "email" | "hmac" | "newCode" | "logger" | "errorReporter"
>;

/**
 * Counts and stores one request under the limits. Gives the email to send, null for nothing. The
 * address key counts every request of the purpose for it, known or not, so a 429 says nothing
 * about accounts (choice 3).
 * Per purpose (B411): a stranger's resets can't block a person's account deletion code.
 */
async function storeUnderLimits(
  deps: SendDeps,
  addressKey: string,
  outgoing: Outgoing,
  ip: string,
  scope?: RequestScope,
): Promise<Result<Parameters<CodeEmailSender["send"]>[0] | null, EmailLimit>> {
  const logger = scope?.logger ?? deps.logger;
  const where = scope ? { requestId: scope.requestId, route: scope.route } : {};
  const now = new Date();
  const addressHmac = deps.hmac("email", addressKey);
  const ipHmac = deps.hmac("ip", ip);

  const outcome = await deps.store.send(async (tx) => {
    await tx.deleteOld(new Date(now.getTime() - EMAIL_CODE_KEEP_MS));
    const counts = await tx.counts({
      purpose: outgoing.purpose,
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
      ...(outgoing.userId ? { userId: outgoing.userId } : {}),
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
  if (outgoing.kind === "nothing") return ok(null);
  const content =
    outgoing.kind === "code" && outcome.code !== null
      ? emails[outgoing.purpose](outcome.code)
      : emails.alreadyAnAccount();
  return ok({ to: outgoing.to, senderName: SENDER_NAME, ...content });
}

/** Still sending when the request had to answer, or why the send failed. */
type SendFailure = "too_slow" | SafeEmailFailReason;

/** The vendor error may hold the address: log and report its safe reason, never the error. */
function reportSendFailed(deps: SendDeps, reason: SendFailure, scope?: RequestScope) {
  (scope?.logger ?? deps.logger).error("email_code_send_failed", {
    code: "email_unavailable",
    reason,
    ...(scope ? { route: scope.route } : {}),
  });
  deps.errorReporter.capture(new Error("email_code_send_failed"), {
    alert: "email_code_send_failed",
    reason,
    ...(scope ? { requestId: scope.requestId, route: scope.route } : {}),
  });
}

/** Stores one request under the limits, then sends. A failed send is `email_unavailable`. */
export async function sendUnderLimits(
  deps: SendDeps,
  addressKey: string,
  outgoing: Outgoing,
  ip: string,
  scope?: RequestScope,
): Promise<Result<void, RequestEmailCodeError>> {
  const stored = await storeUnderLimits(deps, addressKey, outgoing, ip, scope);
  if (!stored.ok) return stored;
  if (!stored.value) return ok(undefined);
  // Only the email port sees the raw address and the code.
  try {
    await deps.email.send(stored.value);
  } catch (error) {
    if (error instanceof VendorCallInTransaction) throw error;
    reportSendFailed(deps, emailFailReason(error), scope);
    return err("email_unavailable");
  }
  return ok(undefined);
}

/**
 * Stores one request under the limits, then sends and answers the same after one fixed time, also
 * when there is nothing to send or the send fails or hangs (B468, B510): only the log and the
 * alert tell. For requests where an error or a fast answer would tell who has an account.
 */
export async function sendInFixedTime(
  deps: SendDeps & { sleep: Sleep },
  addressKey: string,
  outgoing: Outgoing,
  ip: string,
  scope?: RequestScope,
): Promise<Result<void, EmailLimit>> {
  const stored = await storeUnderLimits(deps, addressKey, outgoing, ip, scope);
  if (!stored.ok) return stored;
  const message = stored.value;
  const answerTime = deps.sleep(HIDDEN_SEND_ANSWER_MS);
  if (message) {
    const sending = async () => {
      await deps.email.send(message);
      return null;
    };
    // Still sending at the answer time counts as failed. The race also catches a later error.
    const failure = await Promise.race<SendFailure | null>([
      sending(),
      answerTime.then(() => "too_slow" as const),
    ]).catch((error) => {
      if (error instanceof VendorCallInTransaction) throw error;
      return emailFailReason(error);
    });
    if (failure) reportSendFailed(deps, failure, scope);
  }
  await answerTime;
  return ok(undefined);
}

/**
 * The password of a sign up, checked before its code goes out. Length costs nothing; each leaked
 * lookup counts for the IP.
 */
async function passwordBeforeCode(
  deps: Pick<EmailCodeDeps, "leakedPasswords" | "rateLimits">,
  password: string,
  ip: string,
): Promise<PasswordRejection | "password_check_per_ip" | null> {
  const broken = passwordRuleBroken(password);
  if (broken) return broken;
  const full = await deps.rateLimits.take([
    {
      name: "password_check_per_ip",
      key: ip,
      limit: PASSWORD_CHECKS_PER_IP,
      windowMs: EMAIL_VERIFY_WINDOW_MS,
    },
  ]);
  return full ? "password_check_per_ip" : checkNewPassword(deps.leakedPasswords, password);
}

/**
 * A sign up code to a free address; an address that already logs in, or that a removed person
 * had, gets a notice instead (the login email stays unique). Both send one email, so the time
 * taken says nothing about accounts (choice 3). A given password is checked first, before the
 * address is looked up; `signUp` checks it again. Older apps give none.
 */
export const requestSignUpCode =
  (deps: EmailCodeDeps) =>
  async (
    typedEmail: string,
    ip: string,
    scope?: RequestScope,
    password?: string,
  ): Promise<Result<void, SignUpCodeError>> => {
    const refused = password === undefined ? null : await passwordBeforeCode(deps, password, ip);
    if (refused) return err(refused);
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

/**
 * The live person a typed login name points to: an email (has "@") or a username (B37), trimmed
 * and lower case. A phone never logs in. `key` is the name as typed, for limits and the lockout.
 */
export async function userOfName(logins: UserLoginStore, name: string) {
  const key = name.trim().toLowerCase();
  if (key.includes("@")) return { key, userId: await logins.userIdByEmail(key) };
  // Only a name the contract allows as a username: a phone number never matches one (choice 6).
  if (!usernameSchema.safeParse(key).success) return { key, userId: null };
  return { key, userId: await logins.userIdByUsername(key) };
}

/** The account a reset is for: the typed name's key, and the login email the code goes to. */
async function accountOf(deps: EmailCodeDeps, name: string) {
  const { key, userId } = await userOfName(deps.logins, name);
  const login = await loginOfName(deps.logins, userId);
  return { key, userId: login ? userId : null, email: login?.email ?? null };
}

/** Nobody's id: an unknown name still runs the login lookup, so it takes as long as a known one. */
const NOBODY = "00000000-0000-0000-0000-000000000000";

/** The live login of a looked-up name, with the same database work for an unknown one. */
export const loginOfName = async (logins: UserLoginStore, userId: string | null) => {
  const login = await logins.loginOf(userId ?? NOBODY);
  return userId ? login : null;
};

/**
 * Every lockout key a reset clears: the account key (B274), which log in and the Me checks count,
 * and the names' keys (B37), which nothing counts for a known person now; cleared so they leave no
 * stale rows.
 */
export const lockKeysOf = (
  hmac: LimitsHmac,
  userId: string,
  login: { email: string; username: string | null },
) => [
  hmac("account", userId),
  ...[login.email, login.username].flatMap((name) => (name ? [hmac("name", name)] : [])),
];

/**
 * A reset code to the account's login email for a known name; nothing for an unknown one. Both
 * get the same answer after the same time (B468).
 */
export const requestPasswordReset =
  (deps: EmailCodeDeps & { sleep: Sleep }) =>
  async (name: string, ip: string, scope?: RequestScope): Promise<Result<void, EmailLimit>> => {
    const account = await accountOf(deps, name);
    const outgoing: Outgoing = account.email
      ? { kind: "code", purpose: "password_reset", to: account.email }
      : { kind: "nothing", purpose: "password_reset" };
    return sendInFixedTime(deps, account.key, outgoing, ip, scope);
  };

/** Length counts characters (code points), not UTF-16 units. */
export function passwordRuleBroken(password: string): PasswordRejection | null {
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

export interface Claim {
  id: string;
  at: Date;
}

/**
 * A new password's rules, then the leaked lookup, which fails closed: no check, no new password.
 * Hashes nothing.
 */
export async function checkNewPassword(
  leakedPasswords: LeakedPasswordCheck,
  password: string,
): Promise<PasswordRejection | null> {
  const broken = passwordRuleBroken(password);
  if (broken) return broken;
  let leaked: boolean;
  try {
    leaked = await leakedPasswords.isLeaked(password);
  } catch (error) {
    if (error instanceof VendorCallInTransaction) throw error;
    // The port's error holds no password or hash.
    throw new LoginUnavailable("The leaked-password check could not be reached", false, {
      cause: error,
    });
  }
  return leaked ? "password_leaked" : null;
}

/** The IP's verify limit (every confirm counts toward it). */
export async function underVerifyLimit(
  deps: { store: Pick<EmailCodeStore, "tryVerifyCall">; hmac: LimitsHmac },
  ip: string,
  now: Date,
): Promise<boolean> {
  const since = new Date(now.getTime() - EMAIL_VERIFY_WINDOW_MS);
  return deps.store.tryVerifyCall(deps.hmac("ip", ip), now, since, EMAIL_VERIFY_CALLS_PER_IP);
}

/** The id of the newest code when it is live and this one, else null and a wrong try is spent. */
export async function rightCodeId(
  hmac: LimitsHmac,
  tx: EmailVerifyTx,
  code: string,
  now: Date,
): Promise<string | null> {
  const codeHmac = hmac("code", code);
  const row = await tx.newest();
  if (!row || !isLive(row, now)) {
    hmac.same(NO_CODE_HMAC, codeHmac);
    await tx.addWrongTry(NO_CODE_ID);
    return null;
  }
  if (!hmac.same(row.codeHmac, codeHmac)) {
    await tx.addWrongTry(row.id);
    return null;
  }
  return row.id;
}

/**
 * Claims the newest live code of the purpose for the address (and the person, for an email
 * change). A wrong or missing code spends a try; a right one is marked used.
 */
export async function claimCode(
  deps: Pick<EmailCodeDeps, "store" | "hmac">,
  input: { purpose: EmailCodePurpose; addressKey: string; code: string; userId?: string },
  now: Date,
): Promise<Claim | null> {
  const claimed = await deps.store.verify(
    input.purpose,
    deps.hmac("email", input.addressKey),
    async (tx) => {
      const id = await rightCodeId(deps.hmac, tx, input.code, now);
      // The row lock makes this claim single-use: a second right try now sees a used code.
      if (id) await tx.markUsed(id, now);
      return id;
    },
    input.userId,
  );
  return claimed ? { id: claimed, at: now } : null;
}

/**
 * The checks every sign up and reset confirm shares, in the spec's order: the IP's verify limit,
 * then the password rules (leaked lookup fails closed), with no code try spent; then the claim.
 */
async function checkAndClaim(
  deps: EmailCodeDeps,
  input: { purpose: EmailCodePurpose; addressKey: string; code: string; password: string },
  ip: string,
): Promise<Result<Claim, EmailCodeVerifyError>> {
  const now = new Date();
  if (!(await underVerifyLimit(deps, ip, now))) return err("rate_limited");
  const rejected = await checkNewPassword(deps.leakedPasswords, input.password);
  if (rejected) return err(rejected);
  const claim = await claimCode(deps, input, now);
  return claim ? ok(claim) : err("code_invalid");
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
      logger.warn("email_code_kept_spent");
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

/** The reset saved the new password, but no session could be made (B744): log in with it. */
export class PasswordSavedNoSession extends Error {
  override readonly name = "PasswordSavedNoSession";
}

export interface ConfirmResetInput {
  name: string;
  code: string;
  password: string;
  /** The install's id (B281): only its HMAC is kept on the login row. */
  deviceId?: string | undefined;
}

/**
 * Saves a new password with the `password_reset` code, then answers a session: no session is made
 * for a password that was not saved. A failed mint keeps the saved password and frees the code,
 * unless a session may exist: then the code stays spent.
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
    const { userId } = await userOfName(deps.logins, input.name);
    const login = userId ? await deps.logins.loginOf(userId) : null;
    if (!userId || !login) return err("code_invalid");
    const passwordHash = await deps.hasher.hash(input.password);
    // Ends every session and clears the account's lockout (B37 choice 4, B274).
    const names = lockKeysOf(deps.hmac, userId, login);
    const deviceHmac = deviceHmacOf(deps.hmac, input.deviceId);
    if (!(await deps.logins.savePassword(userId, passwordHash, names, deviceHmac))) {
      return err("code_invalid");
    }
    // The Postgres save cleared them in its transaction; a store apart from it (memory) here.
    await deps.attempts.clear(names);
    try {
      const minted = await mintAfterClaim(deps, logger, claim.value, async () => userId);
      return ok({ session: minted.session });
    } catch (error) {
      if (!(error instanceof LoginUnavailable)) throw error;
      throw new PasswordSavedNoSession("The password is saved, but no session", { cause: error });
    }
  };
