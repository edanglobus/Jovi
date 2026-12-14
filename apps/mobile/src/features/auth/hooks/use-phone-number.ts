import { requestCode } from "@jovi/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { t } from "../../../i18n";
import { authClient } from "../app-auth";

/** Phone number screen: typed number, inline error, sending. Opens the code screen on success. */
export function usePhoneNumber() {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit() {
    if (sending) return;
    setSending(true);
    const result = await requestCode(authClient, typed, new Date());
    setSending(false);
    if (result.kind === "invalid") return setError(t("auth.phone.invalid"));
    if (result.kind === "failed") return setError(t("auth.phone.failed"));
    setError(null);
    router.push({
      pathname: "/code",
      params: { phone: result.phone, sentAt: result.sentAt.toISOString() },
    });
  }

  const change = (value: string) => {
    setTyped(value);
    setError(null);
  };

  return { typed, change, error, sending, submit };
}
