import { codeDigits } from "@jovi/shared";
import { useEffect, useState } from "react";
import { askForCode, type CodeStep, enterCode, firstStep, type LogInStep } from "../log-in-steps";
import { getWebAuth } from "../web-auth";

/** The log in page's state. When the code is accepted the session store moves the page on. */
export function useLogIn() {
  const [step, setStep] = useState<LogInStep>(firstStep);
  const [typedPhone, setTypedPhone] = useState("");
  const [busy, setBusy] = useState(false);
  // "Stay logged in for 30 days" (B118): unticked each time the page opens, read at the code.
  const [remember, setRemember] = useState(false);

  async function sendCode(typed: string) {
    if (busy) return;
    setBusy(true);
    try {
      setStep(await askForCode(getWebAuth().authClient, typed, new Date()));
    } finally {
      setBusy(false);
    }
  }

  async function resend(current: CodeStep) {
    if (busy) return;
    setBusy(true);
    try {
      const next = await askForCode(getWebAuth().authClient, current.phone, new Date());
      // A failed resend keeps the code step open with the retry message.
      setStep(next.step === "code" ? next : { ...current, error: next.error });
    } finally {
      setBusy(false);
    }
  }

  async function changeCode(current: CodeStep, typed: string) {
    if (busy) return;
    // Show the digits at once; the boxes are read-only while a full code is checked.
    setStep({ ...current, digits: codeDigits(typed).digits, error: null });
    setBusy(true);
    try {
      setStep(await enterCode(getWebAuth().authClient, current, typed, { remember }));
    } finally {
      setBusy(false);
    }
  }

  return {
    step,
    busy,
    typedPhone,
    setTypedPhone,
    remember,
    setRemember,
    sendCode: () => sendCode(typedPhone),
    resend,
    changeCode,
    changeNumber: () => setStep(firstStep),
  };
}

/** Now, every second, for the resend timer. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
