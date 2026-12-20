import { useRouter } from "expo-router";
import { useState } from "react";
import { api } from "../../auth";
import { createChangeEmailForm } from "../change-email-form";
import { emailChangeDraft } from "./app-email-change-draft";
import { useFormView } from "./use-form-view";

/** Change email (B278): a sent code opens the code step; the draft carries the new email. */
export function useChangeEmail() {
  const router = useRouter();
  const [form] = useState(() =>
    createChangeEmailForm({
      api,
      draft: emailChangeDraft,
      onSent: () => router.push("/change-email-code"),
      now: () => new Date(),
    }),
  );
  const view = useFormView(form);
  return { view, change: form.change, submit: form.submit };
}
