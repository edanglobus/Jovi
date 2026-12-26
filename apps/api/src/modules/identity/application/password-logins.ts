// Password login, the lockout and Me > Login & security (B37). Specs:
// agent-os/specs/2026-12-13-0840-login ("Email or username and password API") and
// agent-os/specs/2026-12-15-0510-login-without-sms (shape.md "B37 build", choices 4 to 6).
// Wrong, unknown and locked names answer one `login_failed`, after the same hash compare.
import { createHmac } from "node:crypto";
import { err, ok, PASSWORD_MAX_LENGTH, PRODUCT_NAME, type Result } from "@jovi/shared";
import type { EmailCap } from "../../../platform/email-cap";
import { emailFailReason } from "../../../platform/email-failure";
import type { Logger } from "../../../platform/logger";
import { retryAfterSeconds } from "../../../platform/rate-limit";
import { deviceHmacOf } from "./device-hmac";
import {
  checkNewPassword,
  claimCode,
  type EmailCodeDeps,
  type EmailLimit,
  loginOfName,
  normalEmail,
  type PasswordRejection,
  passwordRuleBroken,
  sendInFixedTime,
  underVerifyLimit,
  userOfName,
} from "./email-codes";
import type { LoginAttemptStore, UserLogin } from "./ports";
import { type LoginSession, LoginUnavailable, type RequestScope } from "./sms-codes";

// Abuse guards for everyone, not config (login spec lines 11 to 14).
export const LOGIN_LOCK_TRIES = 5;
export const LOGIN_LOCK_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_FAILURES_PER_IP = 30;
export const USERNAME_TRIES_PER_MINUTE = 20;
// Each finished change also emails the old address, and that notice always goes out (B585).
export const EMAIL_CHANGES_PER_DAY = 5;

export type LoginError = "login_failed" | "rate_limited";

export interface PasswordLoginDeps
  extends Pick<
    EmailCodeDeps,
    | "store"
    | "logins"
    | "email"
    | "hasher"
    | "leakedPasswords"
    | "hmac"
    | "newCode"
    | "rateLimits"
    | "logger"
    | "errorReporter"
  > {
  attempts: LoginAttemptStore;
  /** The day's email count (B526): the change notice counts, but always goes out. */
  emailCap: Pick<EmailCap, "countNotice">;
  sessions: { mint: EmailCodeDeps["sessions"]["mint"] };
  /** The fixed wait before an email change answers (B510). */
  sleep: (ms: number) => Promise<void>;
  /** HMAC of a username under RESERVED_NAMES_HMAC_SECRET (never rotated). */
  reservedHmac: (username: string) => string;
  /** A hash of nothing anyone knows: unknown and locked names are compared against it. */
  dummyHash: Promise<string>;
}

/** HMAC-SHA256 hex of a username, keyed by RESERVED_NAMES_HMAC_SECRET. */
export const createReservedHmac = (secret: string) => (username: string) =>
  createHmac("sha256", secret).update(`username:${username}`).digest("hex");

/** The signed-in caller of a Me change: their session stays, every other one ends. */
export interface MeCaller {
  userId: string;
  sessionId?: string | undefined;
}

/** Over 128 characters is a wrong password, never hashed (login spec line 8). */
const tooLong = (password: string) => [...password].length > PASSWORD_MAX_LENGTH;

/**
 * Takes one try for these names before any compare. A locked name still runs the dummy compare,
 * so it takes as long as a known one; over 128 characters runs none.
 */
async function tryPassword(
  deps: PasswordLoginDeps,
  input: { nameHmacs: string[]; ip: string; password: string; hash: string | null },
): Promise<Result<void, LoginError>> {
  const now = new Date();
  const taken = await deps.attempts.take({
    nameHmacs: input.nameHmacs,
    ipHmac: deps.hmac("ip", input.ip),
    at: now,
    since: new Date(now.getTime() - LOGIN_LOCK_WINDOW_MS),
    nameLimit: LOGIN_LOCK_TRIES,
    ipLimit: LOGIN_FAILURES_PER_IP,
  });
  if (taken.outcome === "ip_limited") return err("rate_limited");
  if (tooLong(input.password)) return err("login_failed");
  const hash = taken.outcome === "locked" ? null : input.hash;
  const right = await deps.hasher.verify(hash ?? (await deps.dummyHash), input.password);
  if (taken.outcome !== "taken" || hash === null || !right) return err("login_failed");
  // Right: the try taken was not a failure. Only a right password reaches here.
  await deps.attempts.forget(taken.ids);
  return ok(undefined);
}

export interface PasswordLoginInput {
  name: string;
  password: string;
  /** The install's random id (B262); only its HMAC is kept. */
  deviceId?: string | undefined;
}

/** Logs in with an email or username and the password, and answers a Supabase session. */
export const logInWithPassword =
  (deps: PasswordLoginDeps) =>
  async (
    input: PasswordLoginInput,
    ip: string,
  ): Promise<Result<{ session: LoginSession }, LoginError>> => {
    const { key, userId } = await userOfName(deps.logins, input.name);
    const login = await loginOfName(deps.logins, userId);
    // A live person's names share one key (B274); an unknown name keeps its own. One row either way.
    const lockKey = userId && login ? deps.hmac("account", userId) : deps.hmac("name", key);
    const tried = await tryPassword(deps, {
      nameHmacs: [lockKey],
      ip,
      password: input.password,
      hash: login?.passwordHash ?? null,
    });
    if (!tried.ok) return tried;
    // Never true here (no user, no hash, so the try failed); it narrows userId for the mint.
    if (!userId) return err("login_failed");
    let session: LoginSession;
    try {
      session = await deps.sessions.mint(userId);
    } catch (error) {
      throw new LoginUnavailable("Supabase Auth could not make the session", false, {
        cause: error,
      });
    }
    // No login row, no session (B229): a failed write throws and nobody gets the tokens.
    await deps.logins.recordLogin(userId, deviceHmacOf(deps.hmac, input.deviceId));
    return ok({ session });
  };

/** The caller's live login, checked with the current password on the account's one counter. */
async function proveCurrent(
  deps: PasswordLoginDeps,
  caller: MeCaller,
  currentPassword: string,
  ip: string,
): Promise<Result<UserLogin, LoginError>> {
  const login = await deps.logins.loginOf(caller.userId);
  if (!login) return err("login_failed");
  const tried = await tryPassword(deps, {
    nameHmacs: [deps.hmac("account", caller.userId)],
    ip,
    password: currentPassword,
    hash: login.passwordHash,
  });
  return tried.ok ? ok(login) : tried;
}

const shown = (login: { email: string; username: string | null }) => ({
  email: login.email,
  username: login.username,
});

/** Login email, username, own name (B483) and contact phone, never a pending email. */
export const getMyLogin = (deps: PasswordLoginDeps) => async (userId: string) => {
  const login = await deps.logins.loginOf(userId);
  if (!login) return null;
  // A failed read fails the request: a null would say "never gave one".
  const name = await deps.logins.nameOf(userId);
  return { ...shown(login), name, phone: await deps.logins.phoneOf(userId) };
};

export type ChangePasswordError = LoginError | PasswordRejection | "login_gone";

/** Changes the password with the current one; every other session ends (in the store). */
export const changePassword =
  (deps: PasswordLoginDeps) =>
  async (
    caller: MeCaller,
    input: { currentPassword: string; newPassword: string },
    ip: string,
  ): Promise<Result<void, ChangePasswordError>> => {
    // The new password's length first: a refused one costs no hashing.
    const broken = passwordRuleBroken(input.newPassword);
    if (broken) return err(broken);
    const proof = await proveCurrent(deps, caller, input.currentPassword, ip);
    if (!proof.ok) return proof;
    const rejected = await checkNewPassword(deps.leakedPasswords, input.newPassword);
    if (rejected) return err(rejected);
    const passwordHash = await deps.hasher.hash(input.newPassword);
    const saved = await deps.logins.changePassword(
      caller.userId,
      passwordHash,
      caller.sessionId ?? null,
    );
    return saved ? ok(undefined) : err("login_gone");
  };

/** "username_rate_limited" is the 20-a-minute limit, apart from the per-IP cap (B274). */
export type SetUsernameError =
  | LoginError
  | "username_rate_limited"
  | "username_taken"
  | "login_gone";

/** Adds or changes the username with the current password (choice 5). */
export const setUsername =
  (deps: PasswordLoginDeps) =>
  async (
    caller: MeCaller,
    input: { username: string; currentPassword: string },
    ip: string,
  ): Promise<Result<{ email: string; username: string | null }, SetUsernameError>> => {
    const full = await deps.rateLimits.take([
      {
        name: "username_per_user",
        key: caller.userId,
        limit: USERNAME_TRIES_PER_MINUTE,
        windowMs: 60_000,
      },
    ]);
    if (full) return err("username_rate_limited");
    const proof = await proveCurrent(deps, caller, input.currentPassword, ip);
    if (!proof.ok) return proof;
    const username = input.username.trim().toLowerCase();
    const saved = await deps.logins.saveUsername(
      caller.userId,
      username,
      deps.reservedHmac(username),
      caller.sessionId ?? null,
    );
    if (saved === "taken") return err("username_taken");
    if (saved === "gone") return err("login_gone");
    return ok({ email: proof.value.email, username });
  };

/** The person used up their email changes: how long until they can ask again. */
export interface EmailChangeLimited {
  ok: false;
  error: "email_change_per_user";
  retryAfterSeconds: number;
}

/**
 * Emails a code to the new address, bound to the caller and the address. An address another
 * person uses gets the same answer after the same time and no code; the request still counts
 * (choice 3, B510).
 */
export const requestEmailChange =
  (deps: PasswordLoginDeps) =>
  async (
    caller: MeCaller,
    input: { newEmail: string; currentPassword: string },
    ip: string,
    scope?: RequestScope,
  ): Promise<Result<void, LoginError | EmailLimit> | EmailChangeLimited> => {
    const proof = await proveCurrent(deps, caller, input.currentPassword, ip);
    if (!proof.ok) return proof;
    // After the password: a wrong one spends nothing. Before the lookup: a taken address counts too.
    const full = await deps.rateLimits.take([
      {
        name: "email_change_per_user",
        key: caller.userId,
        limit: EMAIL_CHANGES_PER_DAY,
        windowMs: 24 * 60 * 60 * 1000,
      },
    ]);
    if (full) {
      const wait = retryAfterSeconds(full.waitMs);
      return { ok: false, error: "email_change_per_user", retryAfterSeconds: wait };
    }
    const email = normalEmail(input.newEmail);
    const taken = await deps.logins.emailTaken(email);
    return sendInFixedTime(
      deps,
      email,
      taken
        ? { kind: "nothing", purpose: "email_change", userId: caller.userId }
        : { kind: "code", purpose: "email_change", to: email, userId: caller.userId },
      ip,
      scope,
    );
  };

/** The notice to the old address. Never a code, so the subject and text are fixed. */
const emailChangedNotice = {
  subject: `Your ${PRODUCT_NAME} login email changed`,
  text: `The login email of your ${PRODUCT_NAME} account was changed to another address. If you did not do this, reset your password with your new login email or contact the business owner.`,
};

/**
 * Makes the new address the login email after its code. It is checked free again in the save;
 * the old address gets a notice (a failed notice is logged, not an error).
 */
export const confirmEmailChange =
  (deps: PasswordLoginDeps) =>
  async (
    caller: MeCaller,
    input: { newEmail: string; code: string },
    ip: string,
    scope?: RequestScope,
  ): Promise<
    Result<{ email: string; username: string | null }, "rate_limited" | "code_invalid">
  > => {
    const logger: Logger = scope?.logger ?? deps.logger;
    const now = new Date();
    if (!(await underVerifyLimit(deps, ip, now))) return err("rate_limited");
    const email = normalEmail(input.newEmail);
    const claim = await claimCode(
      deps,
      { purpose: "email_change", addressKey: email, code: input.code, userId: caller.userId },
      now,
    );
    if (!claim) return err("code_invalid");
    const saved = await deps.logins.changeEmail(caller.userId, email, caller.sessionId ?? null);
    if (saved.outcome !== "saved") return err("code_invalid");
    await deps.emailCap.countNotice("email_changed");
    try {
      await deps.email.send({
        to: saved.oldEmail,
        senderName: PRODUCT_NAME,
        ...emailChangedNotice,
      });
    } catch (error) {
      // The vendor error may hold the address: log its safe reason only.
      logger.warn("email_change_notice_failed", {
        code: "email_unavailable",
        reason: emailFailReason(error),
      });
    }
    const login = await deps.logins.loginOf(caller.userId);
    return ok({ email, username: login?.username ?? null });
  };
