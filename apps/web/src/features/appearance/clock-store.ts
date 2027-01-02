// The clock this browser keeps (B1040): a plain word in localStorage, as the look.
import { createClockStore } from "@jovi/shared";
import { useSyncExternalStore } from "react";
import { browserStorage } from "../new-look";

let store: ReturnType<typeof createClockStore> | undefined;

/** This page's one store of the clock, made on the first ask. */
export function getClockStore() {
  store ??= createClockStore(browserStorage);
  return store;
}

/** What is picked. The root of the app asks first, so no time is drawn before the saved clock is read. */
export function useClockChoice() {
  const { subscribe, choice } = getClockStore();
  return useSyncExternalStore(subscribe, choice);
}
