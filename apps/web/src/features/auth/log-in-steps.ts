// The log in page's steps as plain data: phone step, then code step, then signed in. Pages and
// hooks only show these; the sign-in rules are the shared ones the phone app uses.
import {
  type AuthClient,
  formatUsPhone,
  type PhoneE164,
  requestCode,
  resendText,
  secondsUntilResend,
  typeCode,
} from "@jovi/shared";
import type { TextKey } from "../../i18n";

export interface PhoneStep {
  step: "phone";
  error: TextKey | null;
}

export interface CodeStep {
  step: "code";
  phone: PhoneE164;
  shownPhone: string;
  sentAt: Date;
  digits: string;
  error: TextKey | null;
}

export type LogInStep = PhoneStep | CodeStep | { step: "signed_in" };

export const firstStep: PhoneStep = { step: "phone", error: null };

/** "Send code" on the phone step: the code step, or the phone step with an error. */
export async function askForCode(
  auth: AuthClient,
  typed: string,
  now: Date,
): Promise<PhoneStep | CodeStep> {
  const result = await requestCode(auth, typed, now);
  if (result.kind === "invalid") return { step: "phone", error: "logIn.phone.invalid" };
  if (result.kind === "failed") return { step: "phone", error: "logIn.phone.failed" };
  return {
    step: "code",
    phone: result.phone,
    shownPhone: formatUsPhone(result.phone),
    sentAt: result.sentAt,
    digits: "",
    error: null,
  };
}

/** One change in the code boxes. At the 6th digit it signs in with no button tap. */
export async function enterCode(
  auth: AuthClient,
  current: CodeStep,
  typed: string,
  options: { remember?: boolean } = {},
): Promise<CodeStep | { step: "signed_in" }> {
  const { digits, result } = await typeCode(auth, current.phone, typed, options);
  if (!result) return { ...current, digits, error: null };
  if (result.kind === "signed_in") return { step: "signed_in" };
  return {
    ...current,
    digits: "",
    error: result.kind === "wrong" ? "logIn.code.wrong" : "logIn.code.failed",
  };
}

/** "0:24" while resend must wait, null when the resend link shows. */
export const resendWait = (current: CodeStep, now: Date): string | null =>
  resendText(secondsUntilResend(current.sentAt, now)).wait;
