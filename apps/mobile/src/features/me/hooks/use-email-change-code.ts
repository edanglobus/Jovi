import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { api, useSignedIn } from "../../auth";
import { createEmailChangeCodeForm } from "../change-email-form";
import { emailChangeDraft } from "../email-change-draft";
import { useFormView } from "./use-form-view";

/** The email change code step (B278): confirmed, back to Login & security with the new email. */
export function useEmailChangeCode() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const userId = useSignedIn()?.userId;
  const [form] = useState(() =>
    createEmailChangeCodeForm({
      api,
      draft: emailChangeDraft,
      queryClient,
      userId,
      onDone: () => router.dismissTo("/login-security"),
      now: () => new Date(),
    }),
  );
  // Read once: a confirmed change drops the draft while the screen is leaving.
  const [hasDraft] = useState(() => emailChangeDraft.read() !== null);
  // Redrawn each second so the resend wait counts down.
  const view = useFormView(form, 1000);
  return {
    view,
    hasDraft,
    change: form.change,
    confirm: form.confirm,
    resend: form.resend,
  };
}
