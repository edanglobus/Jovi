// The tab's own session in sessionStorage: supabase-js's value, plus what the session owner notes
// beside it (B394, B396, spec 2026-12-22-2004-web-session-order). Only `session-owner.ts` uses it.
import type { AuthSession } from "@jovi/shared";
import { tabStorage } from "./tab-storage";

/**
 * "1": the browser may still remember a session that no log out has ended. "2": as "1", and Log
 * out was pressed here (B442): the tab never looks at the cookie until the next log in. No id.
 */
const LEFT_OVER = "jovi.web-session-left";
const PRESSED = "2";
/** When this tab's person logged in, by the device's clock (ms). */
const LOGGED_IN_AT = "jovi.log-in-at";

export interface TabTokens {
  accessToken: string;
  refreshToken: string;
  /** Seconds, as supabase-js saves it. */
  expiresAt: number;
}

/**
 * `savedKey` is where the session is saved. `clientKey` is the name supabase-js knows, its own per
 * page: its channel between tabs is named after it, so no other tab's sign in or out gets here.
 */
export function createTabSession(savedKey: string, clientKey: string) {
  /** What supabase-js writes while a log in runs. The tab gets it when the log in is settled. */
  let held: Map<string, string> | null = null;
  const saved = (key: string) => key.replace(clientKey, savedKey);
  const savedValue = () => {
    try {
      return JSON.parse(tabStorage.getItem(savedKey) ?? "null");
    } catch {
      return null;
    }
  };
  const isPressed = () => tabStorage.getItem(LEFT_OVER) === PRESSED;
  const clearSession = () => {
    for (const key of [savedKey, LOGGED_IN_AT]) tabStorage.removeItem(key);
  };

  return {
    /** For supabase-js. While a log in runs it can't remove: a dead refresh of the last person would. */
    storage: {
      getItem: (key: string) => held?.get(saved(key)) ?? tabStorage.getItem(saved(key)),
      setItem: (key: string, value: string) =>
        held ? void held.set(saved(key), value) : tabStorage.setItem(saved(key), value),
      removeItem: (key: string) => (held ? undefined : tabStorage.removeItem(saved(key))),
    },
    isHeld: () => held !== null,
    hold() {
      held = new Map();
    },
    /** The log in is settled: what was held goes to the tab, or nowhere. */
    release(toTab: boolean) {
      const items = held ?? [];
      held = null;
      if (!toTab) return;
      for (const [key, value] of items) tabStorage.setItem(key, value);
    },
    /** The saved tokens, read in one step so that a late log out can never take the next person's. */
    tokens(): TabTokens | null {
      const value = savedValue();
      if (!value) return null;
      const { access_token, refresh_token, expires_at } = value;
      return { accessToken: access_token, refreshToken: refresh_token, expiresAt: expires_at };
    },
    /** The saved session, also while it can't be opened. */
    savedSession(): AuthSession | null {
      const value = savedValue();
      return value && { accessToken: value.access_token, userId: value.user?.id ?? "" };
    },
    noteLogIn(isLeftOver: boolean) {
      tabStorage.setItem(LOGGED_IN_AT, String(Date.now()));
      if (isLeftOver) tabStorage.setItem(LEFT_OVER, "1");
      else tabStorage.removeItem(LEFT_OVER);
    },
    isLeftOver: () => tabStorage.getItem(LEFT_OVER) !== null,
    isPressed,
    notePress: () => tabStorage.setItem(LEFT_OVER, PRESSED),
    /** 0 when it was not saved (a log in from before B394): any log out is later. */
    loggedInAt: () => Number(tabStorage.getItem(LOGGED_IN_AT) ?? 0),
    /** The tokens and the log in time. The flag stays. */
    clearSession,
    /** An end: "2" stays, or a reload would sign them in from the cookie. */
    clear() {
      clearSession();
      if (!isPressed()) tabStorage.removeItem(LEFT_OVER);
    },
    /** Also the flag: the cookie keeps the log in, or a log out ended all there was. */
    clearAll() {
      clearSession();
      tabStorage.removeItem(LEFT_OVER);
    },
  };
}

export type TabSession = ReturnType<typeof createTabSession>;
