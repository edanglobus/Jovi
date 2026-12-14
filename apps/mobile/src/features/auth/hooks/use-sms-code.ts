import type { PhoneE164 } from "@jovi/shared";
import { useEffect, useState } from "react";
import { t } from "../../../i18n";
import { authClient } from "../app-auth";
import {
  codeDigits,
  requestCode,
  resendText,
  type SubmitCodeResult,
  secondsUntilResend,
  submitCode,
  typeCode,
} from "../login";

/** SMS code screen: the 6 boxes, the error, and the resend timer. Signs in at the 6th digit. */
export function useSmsCode(phone: PhoneE164, firstSentAt: Date) {
  const [digits, setDigits] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [sentAt, setSentAt] = useState(firstSentAt);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  function show(result: SubmitCodeResult) {
    // Signed in: the session store switches to the tabs by itself.
    if (result.kind === "signed_in") return;
    setDigits("");
    setError(t(result.kind === "wrong" ? "auth.code.wrong" : "auth.code.failed"));
  }

  async function verify() {
    setVerifying(true);
    const result = await submitCode(authClient, phone, digits);
    setVerifying(false);
    show(result);
  }

  async function change(typed: string) {
    if (verifying) return;
    setError(null);
    // Show the digits at once; the boxes go read-only while a full code is checked.
    const shown = codeDigits(typed);
    setDigits(shown.digits);
    setVerifying(shown.complete);
    const next = await typeCode(authClient, phone, typed);
    setVerifying(false);
    if (next.result) show(next.result);
  }

  async function resend() {
    if (resending) return;
    setResending(true);
    const result = await requestCode(authClient, phone, new Date());
    setResending(false);
    if (result.kind === "sent") {
      setSentAt(result.sentAt);
      setError(null);
    } else {
      setError(t("auth.phone.failed"));
    }
  }

  const wait = resendText(secondsUntilResend(sentAt, now)).wait;
  return { digits, change, error, verifying, wait, resend, verify };
}
