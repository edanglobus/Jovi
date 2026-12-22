import { useQuery } from "@tanstack/react-query";
import { useNavigation, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { api, sessionStore, signOut, useSignedIn } from "../../auth";
import { accountWipe, currentUnsentSource } from "../../shell";
import { createDeleteAccount } from "../delete-account";
import { myLoginQuery } from "../login-security";
import { useFormView } from "./use-form-view";

interface Navigation {
  addListener(event: "beforeRemove", listener: (event: LeaveEvent) => void): () => void;
  setOptions(options: { gestureEnabled: boolean }): void;
}
interface LeaveEvent {
  preventDefault(): void;
}

/** Delete my account (B324), for whoever opened it. Read fresh each time the screen opens. */
export function useDeleteAccount() {
  const router = useRouter();
  const userId = useSignedIn()?.userId;
  // Read by the Account screen; only the words "Sent to" need it.
  const login = useQuery(myLoginQuery(api, userId));
  const email = useRef("");
  email.current = login.data?.email ?? "";
  const [flow] = useState(() =>
    createDeleteAccount({
      api,
      userId: userId ?? "",
      email: () => email.current,
      session: sessionStore,
      unsent: currentUnsentSource,
      accountWipe,
      logOut: signOut,
      onClose: () => router.back(),
      now: () => new Date(),
    }),
  );
  useEffect(() => {
    void flow.open();
  }, [flow]);
  // Redrawn each second so the resend wait counts down.
  const view = useFormView(flow, 1000);
  const { canClose } = view;
  const navigation = useNavigation<Navigation>();
  // Back and the swipe wait for the answer of a delete on its way.
  useEffect(() => navigation.setOptions({ gestureEnabled: canClose }), [navigation, canClose]);
  useEffect(
    () =>
      navigation.addListener("beforeRemove", (event) => {
        if (!flow.view().canClose && sessionStore.state().status === "signed_in") {
          event.preventDefault();
        }
      }),
    [navigation, flow],
  );
  return { flow, view };
}
