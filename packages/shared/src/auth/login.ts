// Phone sign-in steps the screens call (login spec, B11). Pure logic over the AuthClient port,
// so each acceptance line is a plain test. The real limits are the API's (B42, B43).
import { type AppConfig, passwordLogin } from "../config/app-config";
import { SMS_CODE_LENGTH, SMS_RESEND_SECONDS } from "../constants/limits";
import { type PhoneE164, toE164 } from "../phone";
import type { AuthClient, VerifyOptions } from "./auth-client";

export type WelcomeWay = "log_in" | "create_account";

/**
 * Ways in on Welcome (B132, ADR 0020): no phone code in V0. "Log in" (email or username and
 * password) only with the `passwordLogin` flag (on in the phone app since B44).
 */
export const welcomeWays = (config: AppConfig): WelcomeWay[] =>
  passwordLogin(config) ? ["log_in", "create_account"] : ["create_account"];

/** A US number typed after the fixed "+1" (pilot market). Anything else is refused. */
export function toUsPhone(typed: string): PhoneE164 | null {
  const result = toE164(typed);
  return result.ok && result.value.startsWith("+1") ? result.value : null;
}

export type RequestCodeResult =
  | { kind: "sent"; phone: PhoneE164; sentAt: Date }
  | { kind: "invalid" }
  | { kind: "failed" };

export async function requestCode(
  auth: AuthClient,
  typed: string,
  now: Date,
): Promise<RequestCodeResult> {
  const phone = toUsPhone(typed);
  if (!phone) return { kind: "invalid" };
  const sent = await auth.sendCode(phone);
  return sent.ok ? { kind: "sent", phone, sentAt: now } : { kind: "failed" };
}

/** Keeps digits only, at most 6. `complete` means: send it now, no button tap. */
export function codeDigits(typed: string): { digits: string; complete: boolean } {
  const digits = typed.replace(/\D/g, "").slice(0, SMS_CODE_LENGTH);
  return { digits, complete: digits.length === SMS_CODE_LENGTH };
}

export type SubmitCodeResult = { kind: "signed_in" } | { kind: "wrong" } | { kind: "failed" };

export async function submitCode(
  auth: AuthClient,
  phone: PhoneE164,
  code: string,
  options?: VerifyOptions,
): Promise<SubmitCodeResult> {
  const result = await auth.verifyCode(phone, code, options);
  if (result.ok) return { kind: "signed_in" };
  return result.error === "wrong_code" ? { kind: "wrong" } : { kind: "failed" };
}

export type TypeCodeResult = { digits: string; result: SubmitCodeResult | null };

/** One change in the code boxes: keeps the digits and, at the 6th, signs in with no button tap. */
export async function typeCode(
  auth: AuthClient,
  phone: PhoneE164,
  typed: string,
  options?: VerifyOptions,
): Promise<TypeCodeResult> {
  const { digits, complete } = codeDigits(typed);
  return { digits, result: complete ? await submitCode(auth, phone, digits, options) : null };
}

/** Whole seconds until resend, rounded up, 0 when it may be asked for. */
export function secondsUntilResend(sentAt: Date, now: Date): number {
  const left = SMS_RESEND_SECONDS - (now.getTime() - sentAt.getTime()) / 1000;
  return Math.max(0, Math.ceil(left));
}

/** "0:24" while waiting; null means show the resend link. */
export function resendText(seconds: number): { wait: string | null } {
  if (seconds <= 0) return { wait: null };
  const minutes = Math.floor(seconds / 60);
  return { wait: `${minutes}:${String(seconds % 60).padStart(2, "0")}` };
}

/** "+1 555-214-0198" for the code screen. Other numbers show as stored. */
export function formatUsPhone(phone: PhoneE164): string {
  const match = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(phone);
  return match ? `+1 ${match[1]}-${match[2]}-${match[3]}` : phone;
}

/** "555-214-0198" everywhere else: US phones show without the +1. */
export const usPhoneText = (phone: string): string =>
  formatUsPhone(phone as PhoneE164).replace(/^\+1 /, "");
