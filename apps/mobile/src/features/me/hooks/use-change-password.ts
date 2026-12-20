import { useRouter } from "expo-router";
import { useState } from "react";
import { api } from "../../auth";
import { createChangePasswordForm } from "../change-password-form";
import { useFormView } from "./use-form-view";

/** Change password (B278): saved, back to Login & security; this session stays signed in. */
export function useChangePassword() {
  const router = useRouter();
  const [form] = useState(() => createChangePasswordForm({ api, onDone: () => router.back() }));
  const view = useFormView(form);
  return { view, change: form.change, submit: form.submit };
}
