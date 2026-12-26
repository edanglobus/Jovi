// Sign up and forgot password by emailed code (B132, spec 2026-12-15-0510-login-without-sms),
// and log in with a password (B44, spec 2026-12-19-0731-phone-password-login).
// Pure steps the screens call: the API decides, these only check the form, call the contract
// routes and hand the minted session to the app's Supabase client.
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../constants/limits";
import type { ApiClient, ApiResult } from "../contract/client";
import {
  confirmPasswordReset,
  logInWithPassword,
  loginEmailSchema,
  requestPasswordReset,
  sendSignUpCode,
  signUp,
} from "../contract/identity";
import { oneLine } from "../control-characters";
import { type PhoneE164, toE164 } from "../phone";
import { mayHaveWorked } from "./delete-account-steps";

/** Hands a session the API minted to the app's Supabase client; false when it can't be kept. */
export interface SessionAdopter {
  adoptSession(tokens: { accessToken: string; refreshToken: string }): Promise<boolean>;
}

type Api = Pick<ApiClient, "call">;

export type SignUpFieldProblem = "required" | "invalid" | "too_short" | "too_long" | "leaked";

export interface SignUpForm {
  name: string;
  email: string;
  /** Optional contact phone, of any country; a picked country with no number is none. */
  phone: string;
  password: string;
}

export type SignUpProblems = Partial<Record<keyof SignUpForm, SignUpFieldProblem>>;

/** The password rules the API checks too (length only; the leaked list is the API's). */
export function passwordProblem(password: string): SignUpFieldProblem | null {
  const length = [...password].length;
  if (length === 0) return "required";
  if (length < PASSWORD_MIN_LENGTH) return "too_short";
  if (length > PASSWORD_MAX_LENGTH) return "too_long";
  return null;
}

/** Every field problem at once, so the screen marks them all. Empty means send. */
export function checkSignUpForm(form: SignUpForm): SignUpProblems {
  const problems: SignUpProblems = {};
  if (oneLine(form.name) === "") problems.name = "required";
  if (form.email.trim() === "") problems.email = "required";
  else if (!loginEmailSchema.safeParse(form.email).success) problems.email = "invalid";
  const phone = toE164(form.phone);
  if (!phone.ok && phone.error === "phone_invalid") problems.phone = "invalid";
  const password = passwordProblem(form.password);
  if (password) problems.password = password;
  return problems;
}

/** A checked sign up, ready for the code screen. */
export interface SignUpDetails {
  name: string;
  email: string;
  phone: PhoneE164 | null;
  password: string;
}

export type AskCodeResult =
  | { kind: "sent"; sentAt: Date }
  /** A code went out less than 30 s ago: the timer shows. */
  | { kind: "wait" }
  | { kind: "limited" }
  | { kind: "failed" };

type AskAnswer = ApiResult<unknown>;

function askResult(answer: AskAnswer, now: Date): AskCodeResult {
  if (answer.ok) return { kind: "sent", sentAt: now };
  if (answer.error.code === "resend_too_soon") return { kind: "wait" };
  if (answer.error.code === "rate_limited") return { kind: "limited" };
  return { kind: "failed" };
}

const PASSWORD_REASONS = ["too_short", "too_long", "leaked"] as const;

/** Why the API turned the password down, or null when it did not. */
function rejectedPassword(answer: AskAnswer): (typeof PASSWORD_REASONS)[number] | null {
  if (answer.ok || answer.error.code !== "password_rejected") return null;
  return PASSWORD_REASONS.find((r) => r === answer.error.details?.[0]?.message) ?? "leaked";
}

/**
 * Checks the form, then asks for the sign up code. The password goes along, so a leaked one is
 * marked on the form and no code is sent. The answer is the same for every address.
 */
export async function askSignUpCode(
  api: Api,
  form: SignUpForm,
  now: Date,
): Promise<AskCodeResult | { kind: "invalid"; problems: SignUpProblems }> {
  const problems = checkSignUpForm(form);
  if (Object.keys(problems).length > 0) return { kind: "invalid", problems };
  const answer = await api.call(sendSignUpCode, {
    body: { email: form.email, password: form.password },
  });
  const rejected = rejectedPassword(answer);
  if (rejected) return { kind: "invalid", problems: { password: rejected } };
  return askResult(answer, now);
}

/** The details the code screen needs, from a form `checkSignUpForm` passed. */
export function signUpDetails(form: SignUpForm): SignUpDetails {
  const phone = toE164(form.phone);
  return {
    name: oneLine(form.name),
    email: form.email.trim().toLowerCase(),
    phone: phone.ok ? phone.value : null,
    password: form.password,
  };
}

/** Asks for a reset code for an email or username. The answer never says if it is known. */
export async function askPasswordReset(
  api: Api,
  name: string,
  now: Date,
): Promise<AskCodeResult | { kind: "invalid" }> {
  const asked = oneLine(name);
  if (asked === "") return { kind: "invalid" };
  const answer = await api.call(requestPasswordReset, { body: { name: asked } });
  return askResult(answer, now);
}

export type FinishResult =
  | { kind: "signed_in" }
  | { kind: "wrong_code" }
  | { kind: "password"; problem: "too_short" | "too_long" | "leaked" }
  | { kind: "limited" }
  /** It worked, but there is no session: not kept here (B696) or not made by the API (B744). */
  | { kind: "log_in_next" }
  /** The answer is lost: it may have worked, and then the code is used up (B732). */
  | { kind: "unknown" }
  | { kind: "failed" };

/** Turns the confirm answer into what the screen shows; a session is handed to Supabase. */
async function finish(adopter: SessionAdopter, answer: AskAnswer): Promise<FinishResult> {
  if (answer.ok) {
    const { session } = answer.value as {
      session: { accessToken: string; refreshToken: string };
    };
    const kept = await adopter.adoptSession({
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    });
    return { kind: kept ? "signed_in" : "log_in_next" };
  }
  const { code } = answer.error;
  if (code === "code_invalid") return { kind: "wrong_code" };
  if (code === "rate_limited") return { kind: "limited" };
  if (code === "password_saved") return { kind: "log_in_next" };
  const rejected = rejectedPassword(answer);
  if (rejected) return { kind: "password", problem: rejected };
  // `auth_unavailable` is a 5xx, but the API's own "try again".
  return { kind: code !== "auth_unavailable" && mayHaveWorked(answer) ? "unknown" : "failed" };
}

/** Makes the account with the emailed code and signs in. */
export async function finishSignUp(
  api: Api,
  adopter: SessionAdopter,
  details: SignUpDetails,
  code: string,
): Promise<FinishResult> {
  const answer = await api.call(signUp, {
    body: {
      email: details.email,
      code,
      password: details.password,
      name: details.name,
      ...(details.phone ? { phone: details.phone } : {}),
    },
  });
  return finish(adopter, answer);
}

/** Saves the new password with the emailed code and signs in. */
export async function finishPasswordReset(
  api: Api,
  adopter: SessionAdopter,
  input: {
    name: string;
    code: string;
    password: string;
    /** This install's id (B281), like `logIn`; null leaves the key out. */
    deviceId: string | null;
  },
): Promise<FinishResult> {
  const problem = passwordProblem(input.password);
  if (problem === "too_short" || problem === "too_long") return { kind: "password", problem };
  if (problem === "required") return { kind: "password", problem: "too_short" };
  const answer = await api.call(confirmPasswordReset, {
    body: {
      name: oneLine(input.name),
      code: input.code,
      password: input.password,
      ...(input.deviceId !== null ? { deviceId: input.deviceId } : {}),
    },
  });
  return finish(adopter, answer);
}

export interface LogInInput {
  /** Email or username, as typed. */
  name: string;
  password: string;
  /** This install's id (B262); null when the phone can't keep one. */
  deviceId: string | null;
}

export type LogInResult =
  | { kind: "signed_in" }
  /** Wrong password, unknown name or locked name: one answer, never which (ADR 0020). */
  | { kind: "wrong" }
  | { kind: "limited" }
  | { kind: "offline" }
  | { kind: "failed" }
  | { kind: "invalid"; empty: ("name" | "password")[] };

/** Logs in with an email or username and the password; the session is handed to Supabase. */
export async function logIn(
  api: Api,
  adopter: SessionAdopter,
  input: LogInInput,
): Promise<LogInResult> {
  const name = oneLine(input.name);
  const empty: ("name" | "password")[] = [];
  if (name === "") empty.push("name");
  if (input.password === "") empty.push("password");
  if (empty.length > 0) return { kind: "invalid", empty };
  const answer = await api.call(logInWithPassword, {
    body: {
      name,
      password: input.password,
      ...(input.deviceId !== null ? { deviceId: input.deviceId } : {}),
    },
  });
  if (answer.ok) {
    const result = await finish(adopter, answer);
    return result.kind === "signed_in" ? result : { kind: "failed" };
  }
  if (answer.error.code === "login_failed") return { kind: "wrong" };
  if (answer.error.code === "rate_limited") return { kind: "limited" };
  if (answer.error.code === "service_unavailable") return { kind: "offline" };
  return { kind: "failed" };
}
