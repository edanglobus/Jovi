// The saved day on this phone: put in the client once at app start, saved each time the app leaves the front.
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { deviceStorage, onSignOut, sessionStore, useSignedIn } from "../auth";
import { openWithSavedSchedule } from "../my-schedule";
import { createCopySaver, openWithCopy } from "./opening-copy";

/** A phone whose storage hangs opens without the copy. */
const LIMIT_MS = 500;

const signedInNow = (): string | null => {
  const state = sessionStore.state();
  return state.status === "signed_in" ? state.session.userId : null;
};

const isSignedIn = (userId: string) => signedInNow() === userId;

const saver = createCopySaver(deviceStorage, isSignedIn);
onSignOut(saver.clear);
// However the log in ended, and at a start with nobody logged in.
sessionStore.subscribe(() => {
  if (sessionStore.state().status === "signed_out") void saver.clear();
});

/** False while the copy is read, only at an app start with someone logged in. */
export function useOpeningCopy(): boolean {
  const client = useQueryClient();
  const userId = useSignedIn()?.userId ?? null;
  const [startedAs] = useState(userId);
  const [isRead, setIsRead] = useState(startedAs === null);

  useEffect(() => {
    if (startedAs === null) return;
    const now = Date.now();
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    const done = () => setIsRead(true);
    const limit = setTimeout(done, LIMIT_MS);
    void Promise.allSettled([
      openWithCopy(client, deviceStorage, { userId: startedAs, now, timeZone, isSignedIn }),
      openWithSavedSchedule(client, startedAs, now),
    ]).then(done);
    return () => clearTimeout(limit);
  }, [client, startedAs]);

  useEffect(() => {
    if (userId === null) return;
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active") void saver.save(client, userId);
    });
    return () => listener.remove();
  }, [client, userId]);

  return isRead;
}
