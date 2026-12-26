import { askSignUpCode, finishSignUp, type SignUpDetails } from "@jovi/shared";
import { useState } from "react";
import { t } from "../../../i18n";
import { api, sessionAdopter } from "../app-auth";
import { emailLoginDraft } from "../email-login-draft";
import { askErrorKey, finishErrorKey } from "../email-login-text";
import { useCodeTimer } from "./use-code-timer";

/** Email code for sign up (B132): the code, resend, and Create account. Signed in, the session
 * store opens the tabs by itself. */
export function useEmailCode(details: SignUpDetails, firstSentAt: Date) {
  const [sentAt, setSentAt] = useState(firstSentAt);
  const code = useCodeTimer(sentAt);
  const [error, setError] = useState<string | null>(null);
  /** The line is about the code itself, so the boxes turn red. */
  const [isCodeWrong, setIsCodeWrong] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy || !code.complete) return;
    setBusy(true);
    const result = await finishSignUp(api, sessionAdopter, details, code.digits);
    setBusy(false);
    const failed = finishErrorKey(result);
    if (!failed) return emailLoginDraft.clear();
    code.setDigits("");
    setIsCodeWrong(result.kind === "wrong_code");
    setError(t(failed));
  }

  async function resend() {
    if (busy) return;
    setBusy(true);
    const form = { ...details, phone: "" };
    const result = await askSignUpCode(api, form, new Date());
    setBusy(false);
    if (result.kind === "sent") {
      setSentAt(result.sentAt);
      emailLoginDraft.resent(result.sentAt);
      return setError(null);
    }
    const failed = askErrorKey(result);
    setIsCodeWrong(false);
    setError(failed ? t(failed) : null);
  }

  const change = (typed: string) => {
    setError(null);
    code.change(typed);
  };

  return { ...code, change, error, isCodeWrong, busy, submit, resend };
}
