// The create account page's steps as plain data (B275): the form, then the emailed code. On the
// shared `askSignUpCode` and `finishSignUp` (B132); pages and hooks only show these, the API
// decides every answer.
import {
  type ApiClient,
  askSignUpCode,
  finishSignUp,
  resendText,
  type SignUpFieldProblem,
  type SignUpForm,
  type SignUpProblems,
  SMS_CODE_LENGTH,
  secondsUntilResend,
  signUpDetails,
} from "@jovi/shared";
import type { TextKey } from "../../i18n";
import type { WebSessionAdopter } from "./supabase-auth-client";

type Api = Pick<ApiClient, "call">;

/** One line per field with a problem. */
export type FieldLines = Partial<Record<keyof SignUpForm, TextKey>>;

export interface SignUpFormStep {
  step: "form";
  lines: FieldLines;
  error: TextKey | null;
}

export interface SignUpCodeStep {
  step: "code";
  /** The form as typed when the code was sent; "Edit" shows it again. */
  form: SignUpForm;
  sentAt: Date;
  digits: string;
  codeError: boolean;
  error: TextKey | null;
}

export type SignUpStep = SignUpFormStep | SignUpCodeStep | { step: "signed_in" };

export const firstSignUpStep: SignUpFormStep = { step: "form", lines: {}, error: null };

const PASSWORD_LINES: Record<SignUpFieldProblem, TextKey> = {
  required: "logIn.newPassword.tooShort",
  invalid: "logIn.newPassword.tooShort",
  too_short: "logIn.newPassword.tooShort",
  too_long: "logIn.newPassword.tooLong",
  leaked: "logIn.newPassword.leaked",
};

/** The shared checks' problems as lines to show under each field. */
export function fieldLines(problems: SignUpProblems): FieldLines {
  const lines: FieldLines = {};
  if (problems.name) lines.name = "signUp.nameMissing";
  if (problems.email) {
    lines.email = problems.email === "required" ? "signUp.emailMissing" : "signUp.emailInvalid";
  }
  if (problems.phone) lines.phone = "signUp.phoneInvalid";
  if (problems.password) lines.password = PASSWORD_LINES[problems.password];
  return lines;
}

/** "Email me a code" and resend: the code step, or the form's lines. Same for every address. */
export async function askCode(
  api: Api,
  form: SignUpForm,
  now: Date,
): Promise<SignUpCodeStep | SignUpFormStep> {
  const result = await askSignUpCode(api, form, now);
  switch (result.kind) {
    case "sent":
      return {
        step: "code",
        form,
        sentAt: result.sentAt,
        digits: "",
        codeError: false,
        error: null,
      };
    case "invalid":
      return { step: "form", lines: fieldLines(result.problems), error: null };
    case "wait":
      return { step: "form", lines: {}, error: "logIn.reset.wait" };
    case "limited":
      return { step: "form", lines: {}, error: "logIn.limited" };
    default:
      return { step: "form", lines: {}, error: "logIn.reset.sendFailed" };
  }
}

/**
 * "Create account": signed in (tab only, the design has no "Stay logged in"), the code step with
 * its line, or the form with the password line when the API turned the password down.
 */
export async function createAccount(
  api: Api,
  adopter: WebSessionAdopter,
  current: SignUpCodeStep,
): Promise<SignUpStep> {
  if (current.digits.length !== SMS_CODE_LENGTH) {
    return { ...current, codeError: true, error: "logIn.reset.codeMissing" };
  }
  const result = await finishSignUp(api, adopter, signUpDetails(current.form), current.digits);
  const cleared = { ...current, codeError: false };
  switch (result.kind) {
    case "signed_in":
      return { step: "signed_in" };
    case "wrong_code":
      return { ...current, digits: "", codeError: true, error: "logIn.reset.wrongCode" };
    case "password":
      return { step: "form", lines: { password: PASSWORD_LINES[result.problem] }, error: null };
    case "limited":
      return { ...cleared, error: "logIn.limited" };
    case "log_in_next":
      return { ...cleared, error: "logIn.useNewPassword" };
    case "unknown":
      return { ...cleared, error: "logIn.maybeSaved" };
    default:
      return { ...cleared, error: "signUp.failed" };
  }
}

/** "0:24" while resend must wait, null when the resend link shows. */
export const signUpResendWait = (current: SignUpCodeStep, now: Date): string | null =>
  resendText(secondsUntilResend(current.sentAt, now)).wait;
