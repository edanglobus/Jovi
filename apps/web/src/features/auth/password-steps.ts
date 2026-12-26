// The log in page's steps as plain data (B134): email or username and password, then forgot
// password by emailed code. Pages and hooks only show these; the API decides every answer.
import {
  type ApiClient,
  askPasswordReset,
  finishPasswordReset,
  logInWithPassword,
  oneLine,
  resendText,
  SMS_CODE_LENGTH,
  secondsUntilResend,
} from "@jovi/shared";
import type { TextKey } from "../../i18n";
import type { DeviceId } from "./device-id";
import type { WebSessionAdopter } from "./supabase-auth-client";

type Api = Pick<ApiClient, "call">;

export interface PasswordStep {
  step: "password";
  error: TextKey | null;
}

export interface ResetStep {
  step: "reset";
  error: TextKey | null;
}

export interface ResetCodeStep {
  step: "reset_code";
  name: string;
  sentAt: Date;
  digits: string;
  codeError: boolean;
  error: TextKey | null;
}

export type LogInStep = PasswordStep | ResetStep | ResetCodeStep | { step: "signed_in" };

export const firstStep: PasswordStep = { step: "password", error: null };

/** "Log in": signed in, or the password step with one line. Locked reads like wrong (B130). */
export async function logIn(
  api: Api,
  adopter: WebSessionAdopter,
  form: { name: string; password: string },
  options: { remember?: boolean; deviceId?: DeviceId } = {},
): Promise<PasswordStep | { step: "signed_in" }> {
  const name = oneLine(form.name);
  if (name === "") return { step: "password", error: "logIn.password.nameMissing" };
  if (form.password === "") return { step: "password", error: "logIn.password.passwordMissing" };
  // No id (storage off) means no deviceId key: the log in still goes, with no new-device notice.
  const deviceId = (await options.deviceId?.get()) ?? null;
  const answer = await api.call(logInWithPassword, {
    body: {
      name,
      password: form.password,
      ...(deviceId === null ? {} : { deviceId }),
    },
  });
  if (answer.ok) {
    const kept = await adopter.adoptSession(answer.value.session, { remember: options.remember });
    return kept ? { step: "signed_in" } : { step: "password", error: "logIn.failed" };
  }
  if (answer.error.code === "login_failed")
    return { step: "password", error: "logIn.password.wrong" };
  if (answer.error.code === "rate_limited") return { step: "password", error: "logIn.limited" };
  return { step: "password", error: "logIn.failed" };
}

const MISSING: (TextKey | null)[] = [
  "logIn.password.nameMissing",
  "logIn.password.passwordMissing",
];

/** Where a line of the log in and reset steps belongs: under its field, else above the button. */
export function linePlace(error: TextKey | null): "name" | "password" | "form" {
  if (error === "logIn.password.nameMissing") return "name";
  return error !== null && PASSWORD_FIELD_LINES.includes(error) ? "password" : "form";
}

/** A log in the API turned down (not an empty field): the page clears the password. */
export const triedAndFailed = (next: PasswordStep | { step: "signed_in" }): boolean =>
  next.step === "password" && next.error !== null && !MISSING.includes(next.error);

/** "Email me a code" and resend: the code step, or the line to show. Same for every name. */
export async function askResetCode(
  api: Api,
  name: string,
  now: Date,
): Promise<ResetCodeStep | { error: TextKey }> {
  const result = await askPasswordReset(api, name, now);
  if (result.kind === "sent") {
    return {
      step: "reset_code",
      name: oneLine(name),
      sentAt: result.sentAt,
      digits: "",
      codeError: false,
      error: null,
    };
  }
  if (result.kind === "invalid") return { error: "logIn.password.nameMissing" };
  if (result.kind === "wait") return { error: "logIn.reset.wait" };
  if (result.kind === "limited") return { error: "logIn.limited" };
  return { error: "logIn.reset.sendFailed" };
}

/** "Save and log in": signed in, or the code step with the line. The box is not asked here. */
export async function saveNewPassword(
  api: Api,
  adopter: WebSessionAdopter,
  current: ResetCodeStep,
  password: string,
  // Required so a new caller can't drop the device id by mistake.
  options: { deviceId: DeviceId },
): Promise<ResetCodeStep | { step: "signed_in" }> {
  if (current.digits.length !== SMS_CODE_LENGTH) {
    return { ...current, codeError: true, error: "logIn.reset.codeMissing" };
  }
  const result = await finishPasswordReset(api, adopter, {
    name: current.name,
    code: current.digits,
    password,
    // Same kept id as "Log in" (B281); none means no deviceId key.
    deviceId: (await options.deviceId.get()) ?? null,
  });
  const cleared = { ...current, codeError: false };
  switch (result.kind) {
    case "signed_in":
      return { step: "signed_in" };
    case "wrong_code":
      return { ...current, digits: "", codeError: true, error: "logIn.reset.wrongCode" };
    case "password":
      return { ...cleared, error: PASSWORD_LINES[result.problem] };
    case "limited":
      return { ...cleared, error: "logIn.limited" };
    case "log_in_next":
      return { ...cleared, error: "logIn.useNewPassword" };
    case "unknown":
      return { ...cleared, error: "logIn.maybeSaved" };
    default:
      return { ...cleared, error: "logIn.reset.failed" };
  }
}

const PASSWORD_LINES = {
  too_short: "logIn.newPassword.tooShort",
  too_long: "logIn.newPassword.tooLong",
  leaked: "logIn.newPassword.leaked",
} as const satisfies Record<string, TextKey>;

const PASSWORD_FIELD_LINES: TextKey[] = [
  "logIn.password.passwordMissing",
  // Under the password, yet it never says which part was wrong.
  "logIn.password.wrong",
  ...Object.values(PASSWORD_LINES),
];

/** "0:24" while resend must wait, null when the resend link shows. */
export const resendWait = (current: ResetCodeStep, now: Date): string | null =>
  resendText(secondsUntilResend(current.sentAt, now)).wait;
