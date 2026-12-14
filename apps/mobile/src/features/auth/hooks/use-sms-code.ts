import type { PhoneE164 } from "@jovi/shared";
import { useEffect, useState } from "react";
import { t } from "../../../i18n";
import { authClient } from "../app-auth";
import { codeDigits, requestCode, resendText, secondsUntilResend, submitCode } from "../login";

/** SMS code screen: the 6 boxes, the error, and the resend timer. Signs in at the 6th digit. */
export function useSmsCode(phone: PhoneE164, firstSentAt: Date) {
  const [digits, setDigits] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [sentAt, setSentAt] = useState(firstSentAt);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  async function verify(code: string) {
    setVerifying(true);
    const result = await submitCode(authClient, phone, code);
    setVerifying(false);
    // Signed in: the session store switches to the tabs by itself.
    if (result.kind === "signed_in") return;
    setDigits("");
    setError(t(result.kind === "wrong" ? "auth.code.wrong" : "auth.code.failed"));
  }

  function change(typed: string) {
    if (verifying) return;
    const next = codeDigits(typed);
    setDigits(next.digits);
    setError(null);
    if (next.complete) void verify(next.digits);
  }

  async function resend() {
    const result = await requestCode(authClient, phone, new Date());
    if (result.kind === "sent") {
      setSentAt(result.sentAt);
      setError(null);
    } else {
      setError(t("auth.phone.failed"));
    }
  }

  const wait = resendText(secondsUntilResend(sentAt, now)).wait;
  return { digits, change, error, verifying, wait, resend, verify: () => verify(digits) };
}
