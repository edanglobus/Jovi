import { useQueryClient } from "@tanstack/react-query";
import { useNavigation, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { api, useSignedIn } from "../../auth";
import { createEmailChangeCodeForm } from "../change-email-form";
import { emailChangeDraft } from "./app-email-change-draft";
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
      onRestart: () => router.dismissTo("/change-email"),
      now: () => new Date(),
    }),
  );
  // Read once: a confirmed change drops the draft while the screen is leaving. No password means
  // this step closed before (or the app restarted): start again from Change email.
  const [hasDraft] = useState(() => (emailChangeDraft.read()?.password ?? null) !== null);
  // Leaving the step by any way (back, swipe, done) drops the password. An event, not an effect
  // cleanup, so a dev double mount never drops it while the step is open.
  const navigation = useNavigation<{
    addListener(event: "beforeRemove", listener: () => void): () => void;
  }>();
  useEffect(() => navigation.addListener("beforeRemove", () => form.close()), [navigation, form]);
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
