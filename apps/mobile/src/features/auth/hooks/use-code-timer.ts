import { codeDigits, resendText, secondsUntilResend } from "@jovi/shared";
import { useEffect, useState } from "react";

/** The 6 code boxes and the resend timer the emailed code screens share (B132). */
export function useCodeTimer(sentAt: Date) {
  const [digits, setDigits] = useState("");
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const change = (typed: string) => setDigits(codeDigits(typed).digits);
  const wait = resendText(secondsUntilResend(sentAt, now)).wait;
  return { digits, setDigits, change, complete: codeDigits(digits).complete, wait };
}
