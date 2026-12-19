import { codeDigits } from "@jovi/shared";
import { useEffect, useRef, useState } from "react";
import { createDeviceId } from "../device-id";
import { deviceStorage } from "../device-storage";
import {
  askResetCode,
  firstStep,
  type LogInStep,
  logIn,
  type ResetCodeStep,
  saveNewPassword,
  triedAndFailed,
} from "../password-steps";
import { getWebAuth, publicApi } from "../web-auth";

/** The log in page's state (B134). When a session is kept the session store moves the page on. */
export function useLogIn() {
  const [step, setStep] = useState<LogInStep>(firstStep);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  // One call at a time: a ref, so a second press before the next render is refused too.
  const inFlight = useRef(false);
  // "Stay logged in for 30 days" (B118): unticked each time the page opens, read at log in.
  const [remember, setRemember] = useState(false);

  async function once(work: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const submitLogIn = () =>
    once(async () => {
      const deviceId = createDeviceId(deviceStorage, () => crypto.randomUUID());
      const next = await logIn(
        publicApi(),
        getWebAuth().adopter,
        { name, password },
        { remember, deviceId },
      );
      // The password goes after a failed try; the name stays.
      if (triedAndFailed(next)) setPassword("");
      setStep(next);
    });

  const askCode = () =>
    once(async () => {
      const next = await askResetCode(publicApi(), name, new Date());
      setStep("step" in next ? next : { step: "reset", error: next.error });
    });

  const resend = (current: ResetCodeStep) =>
    once(async () => {
      const next = await askResetCode(publicApi(), current.name, new Date());
      // A failed resend keeps the code step open with its line.
      setStep("step" in next ? next : { ...current, error: next.error });
    });

  const save = (current: ResetCodeStep) =>
    once(async () => {
      setStep(await saveNewPassword(publicApi(), getWebAuth().adopter, current, newPassword));
    });

  const changeCode = (current: ResetCodeStep, typed: string) =>
    setStep({ ...current, digits: codeDigits(typed).digits, codeError: false, error: null });

  return {
    step,
    busy,
    name,
    setName,
    password,
    setPassword,
    newPassword,
    setNewPassword,
    remember,
    setRemember,
    submitLogIn,
    askCode,
    resend,
    save,
    changeCode,
    forgot: () => setStep({ step: "reset", error: null }),
    back: () => {
      setNewPassword("");
      setStep(firstStep);
    },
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
