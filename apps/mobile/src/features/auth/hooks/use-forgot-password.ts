import { askPasswordReset } from "@jovi/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { t } from "../../../i18n";
import { api } from "../app-auth";
import { emailLoginDraft } from "../email-login-draft";
import { askErrorKey } from "../email-login-text";

/** Forgot password (B132): email or username, then New password. The same for every name. */
export function useForgotPassword() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit() {
    if (sending) return;
    setSending(true);
    const result = await askPasswordReset(api, name, new Date());
    setSending(false);
    if (result.kind === "invalid") return setError(t("auth.forgot.nameRequired"));
    const failed = askErrorKey(result);
    if (failed || result.kind !== "sent") return setError(failed ? t(failed) : null);
    emailLoginDraft.set({ kind: "reset", name: name.trim(), sentAt: result.sentAt });
    router.push("/new-password");
  }

  const change = (value: string) => {
    setName(value);
    setError(null);
  };

  return { name, change, error, sending, submit };
}
