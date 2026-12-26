// Words for the sign up and reset steps (B132): each result of the shared steps to its text key.
import type { AskCodeResult, FinishResult, SignUpFieldProblem, SignUpProblems } from "@jovi/shared";
import type { TextKey } from "../../i18n";

const fieldKeys: Record<keyof SignUpProblems, Partial<Record<SignUpFieldProblem, TextKey>>> = {
  name: { required: "auth.signUp.nameRequired" },
  email: { required: "auth.signUp.emailInvalid", invalid: "auth.signUp.emailInvalid" },
  phone: { invalid: "auth.phone.invalid" },
  password: {
    required: "auth.password.tooShort",
    too_short: "auth.password.tooShort",
    too_long: "auth.password.tooLong",
    leaked: "auth.password.leaked",
  },
};

/** The text key for each marked field. */
export function fieldErrorKeys(
  problems: SignUpProblems,
): Partial<Record<keyof SignUpProblems, TextKey>> {
  const keys: Partial<Record<keyof SignUpProblems, TextKey>> = {};
  for (const field of Object.keys(problems) as (keyof SignUpProblems)[]) {
    const problem = problems[field];
    if (problem) keys[field] = fieldKeys[field][problem] ?? "auth.signUp.emailInvalid";
  }
  return keys;
}

/**
 * A failed ask for a code. "sent" has no line; "invalid" only the password's, for a resend that
 * turns it down (the form marks its own fields).
 */
export function askErrorKey(
  result: AskCodeResult | { kind: "invalid"; problems?: SignUpProblems },
): TextKey | null {
  if (result.kind === "invalid") return fieldErrorKeys(result.problems ?? {}).password ?? null;
  if (result.kind === "wait") return "auth.emailCode.wait";
  if (result.kind === "limited") return "auth.emailCode.limited";
  if (result.kind === "failed") return "auth.emailCode.sendFailed";
  return null;
}

/** Where a failed reset's line belongs: under its field, else above the button. */
export function finishErrorPlace(result: FinishResult): "code" | "password" | "form" {
  if (result.kind === "wrong_code") return "code";
  return result.kind === "password" ? "password" : "form";
}

/** A failed sign up or reset; "signed_in" has no line (the session store opens the tabs). */
export function finishErrorKey(result: FinishResult): TextKey | null {
  switch (result.kind) {
    case "signed_in":
      return null;
    case "wrong_code":
      return "auth.code.wrong";
    case "limited":
      return "auth.emailCode.limited";
    case "failed":
      return "auth.emailCode.failed";
    case "log_in_next":
      return "auth.emailCode.logInNext";
    case "unknown":
      return "auth.emailCode.maybeSaved";
    case "password":
      return result.problem === "leaked"
        ? "auth.password.leaked"
        : result.problem === "too_long"
          ? "auth.password.tooLong"
          : "auth.password.tooShort";
  }
}
