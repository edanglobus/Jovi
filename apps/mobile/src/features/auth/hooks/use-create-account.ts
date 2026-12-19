import { askSignUpCode, type SignUpForm, signUpDetails } from "@jovi/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { t } from "../../../i18n";
import { api } from "../app-auth";
import { emailLoginDraft } from "../email-login-draft";
import { askErrorKey, fieldErrorKeys } from "../email-login-text";

type FieldErrors = Partial<Record<keyof SignUpForm, string>>;

/** Create account (B132): the four fields, their errors, and the code email. Opens Email code. */
export function useCreateAccount() {
  const router = useRouter();
  const [form, setForm] = useState<SignUpForm>({ name: "", email: "", phone: "", password: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const change = (field: keyof SignUpForm) => (value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setError(null);
  };

  async function submit() {
    if (sending) return;
    setSending(true);
    const result = await askSignUpCode(api, form, new Date());
    setSending(false);
    if (result.kind === "invalid") {
      const keys = fieldErrorKeys(result.problems);
      const shown: FieldErrors = {};
      for (const [field, key] of Object.entries(keys)) shown[field as keyof SignUpForm] = t(key);
      return setErrors(shown);
    }
    const failed = askErrorKey(result);
    if (failed || result.kind !== "sent") return setError(failed ? t(failed) : null);
    emailLoginDraft.set({ kind: "sign_up", details: signUpDetails(form), sentAt: result.sentAt });
    router.push("/email-code");
  }

  return { form, change, errors, error, sending, submit };
}
