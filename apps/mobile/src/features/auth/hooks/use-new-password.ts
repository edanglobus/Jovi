import { askPasswordReset, finishPasswordReset } from "@jovi/shared";
import { useState } from "react";
import { t } from "../../../i18n";
import { api, deviceId, sessionAdopter } from "../app-auth";
import { emailLoginDraft } from "../email-login-draft";
import { askErrorKey, finishErrorKey, finishErrorPlace } from "../email-login-text";
import { useCodeTimer } from "./use-code-timer";

/** New password (B132): the code and the new password on one screen, then signed in. */
export function useNewPassword(name: string, firstSentAt: Date) {
  const [sentAt, setSentAt] = useState(firstSentAt);
  const code = useCodeTimer(sentAt);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [place, setPlace] = useState<ReturnType<typeof finishErrorPlace>>("form");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy || !code.complete) return;
    setBusy(true);
    const result = await finishPasswordReset(api, sessionAdopter, {
      name,
      code: code.digits,
      password,
      // Same install id as Log in (B281); storage failing sends none and still signs in.
      deviceId: await deviceId.get(),
    });
    setBusy(false);
    const failed = finishErrorKey(result);
    if (!failed) return emailLoginDraft.clear();
    if (result.kind === "wrong_code") code.setDigits("");
    setPlace(finishErrorPlace(result));
    setError(t(failed));
  }

  async function resend() {
    if (busy) return;
    setBusy(true);
    const result = await askPasswordReset(api, name, new Date());
    setBusy(false);
    if (result.kind === "sent") {
      setSentAt(result.sentAt);
      emailLoginDraft.resent(result.sentAt);
      return setError(null);
    }
    const failed = askErrorKey(result);
    setPlace("form");
    setError(failed ? t(failed) : null);
  }

  const change = (typed: string) => {
    setError(null);
    code.change(typed);
  };
  const changePassword = (value: string) => {
    setError(null);
    setPassword(value);
  };

  const errorAt = (at: typeof place) => (place === at ? error : null);

  return {
    ...code,
    change,
    password,
    changePassword,
    codeError: errorAt("code"),
    passwordError: errorAt("password"),
    error: errorAt("form"),
    busy,
    submit,
    resend,
  };
}
