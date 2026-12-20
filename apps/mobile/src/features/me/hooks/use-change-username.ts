import type { MyLogin } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { api, useSignedIn } from "../../auth";
import { createChangeUsernameForm } from "../change-username-form";
import { myLoginKey } from "../login-security";
import { useFormView } from "./use-form-view";

/** Change username (B278): filled from the login Login & security already read. */
export function useChangeUsername() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const userId = useSignedIn()?.userId;
  const [form] = useState(() =>
    createChangeUsernameForm({
      api,
      queryClient,
      userId,
      username: queryClient.getQueryData<MyLogin>(myLoginKey(userId))?.username ?? null,
      onDone: () => router.back(),
    }),
  );
  const view = useFormView(form);
  return { view, change: form.change, submit: form.submit };
}
