import { codeDigits, type SignUpForm } from "@jovi/shared";
import { useState } from "react";
import {
  askCode,
  createAccount,
  firstSignUpStep,
  type SignUpCodeStep,
  type SignUpStep,
} from "../sign-up-steps";
import { getWebAuth, publicApi } from "../web-auth";
import { useOnce } from "./use-once";

const EMPTY_FORM: SignUpForm = { name: "", email: "", phone: "", password: "" };

/** The create account page's state (B275). When a session is kept the gate moves to setup. */
export function useCreateAccount() {
  const [step, setStep] = useState<SignUpStep>(firstSignUpStep);
  const [form, setForm] = useState<SignUpForm>(EMPTY_FORM);
  const { busy, once } = useOnce();

  const change = (key: keyof SignUpForm) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const sendCode = () =>
    once(async () => {
      setStep(await askCode(publicApi(), form, new Date()));
    });

  const resend = (current: SignUpCodeStep) =>
    once(async () => {
      const next = await askCode(publicApi(), current.form, new Date());
      // A failed resend keeps the code step open with its line; a field's line needs the form.
      setStep(next.step === "code" || !next.error ? next : { ...current, error: next.error });
    });

  const finish = (current: SignUpCodeStep) =>
    once(async () => {
      setStep(await createAccount(publicApi(), getWebAuth().adopter, current));
    });

  const changeCode = (current: SignUpCodeStep, typed: string) =>
    setStep({ ...current, digits: codeDigits(typed).digits, codeError: false, error: null });

  return {
    step,
    busy,
    form,
    setName: change("name"),
    setEmail: change("email"),
    setPhone: change("phone"),
    setPassword: change("password"),
    sendCode,
    resend,
    finish,
    changeCode,
    /** "Edit": back to the form, every field kept. */
    edit: () => setStep(firstSignUpStep),
  };
}
