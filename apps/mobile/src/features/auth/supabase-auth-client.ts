// AuthClient on Supabase phone OTP (login spec, B11). The only file that imports
// auth-js: the phone loads Supabase's auth client only, never all of supabase-js (B530).
// The anon key is public by design; RLS and the API protect data.
import {
  type AuthClient,
  type AuthSession,
  err,
  ok,
  type SessionAdopter,
  stopAfter,
} from "@jovi/shared";
import { type Session, AuthClient as SupabaseAuth } from "@supabase/auth-js";
// An inner file on purpose: auth-js does not export its version. A test fails if it moves.
import { version } from "@supabase/auth-js/dist/main/lib/version";
import * as SecureStore from "expo-secure-store";
import { AppState } from "react-native";
import { z } from "zod";
import { createChunkedStorage } from "./chunked-storage";
import { deviceStorage } from "./device-storage";
import { createHeldStorage } from "./held-storage";

/** Gets a new access token now, so claims the API just changed (a joined business) show. */
export interface SessionRefresher {
  refreshSession(): Promise<void>;
}

/** Tells "signed out for good" from "no network at app open": auth-js keeps the session then. */
export interface SavedSessionReader {
  /** Is a session still saved on this phone? Rejects when the read fails. */
  hasSavedSession(): Promise<boolean>;
}

const toSession = (session: Session | null): AuthSession | null =>
  session ? { accessToken: session.access_token, userId: session.user.id } : null;

/** What of auth-js's saved session the app opens with. */
const heldSchema = z.object({
  access_token: z.string().min(1),
  user: z.object({ id: z.string().min(1) }),
});

/**
 * For each call to Supabase (B696): a hung one held the app's opening. To auth-js it is "no network", so
 * the saved session stays. Under the 35 s an API call waits for its token.
 */
const LIMIT_MS = 30_000;

export function createSupabaseAuthClient(
  url: string,
  publishableKey: string,
): AuthClient & SessionAdopter & SessionRefresher & SavedSessionReader {
  // Address, saved name and headers are the same as supabase-js makes them: another `storageKey`
  // would log everyone out.
  const address = url.trim();
  const base = new URL(address.endsWith("/") ? address : `${address}/`);
  const storageKey = `sb-${base.hostname.split(".")[0]}-auth-token`;
  const auth = new SupabaseAuth({
    url: new URL("auth/v1", base).href,
    headers: {
      Authorization: `Bearer ${publishableKey}`,
      apikey: publishableKey,
      "X-Client-Info": `supabase-js/${version}; framework=react-native`,
    },
    storageKey,
    // The session stays in the keychain or keystore, never AsyncStorage.
    storage: createHeldStorage(createChunkedStorage(SecureStore)),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: "implicit",
    // Expo's fetch answers at the headers and auth-js reads the body with no limit of its own, so the
    // body has to be here first.
    fetch: (input, init) =>
      stopAfter(
        LIMIT_MS,
        (signal) =>
          fetch(input, { ...init, signal }).then((answer) =>
            answer
              .clone()
              .text()
              .then(() => answer),
          ),
        init?.signal,
      ),
  });

  // Supabase's advice for apps: refresh tokens only while the app is in front.
  AppState.addEventListener("change", (state) => {
    if (state === "active") auth.startAutoRefresh();
    else auth.stopAutoRefresh();
  });

  return {
    async sendCode(phone) {
      const { error } = await auth.signInWithOtp({ phone });
      return error ? err("send_failed") : ok(null);
    },
    async verifyCode(phone, code) {
      const { data, error } = await auth.verifyOtp({ phone, token: code, type: "sms" });
      const session = toSession(data.session);
      if (session && !error) return ok(session);
      // 4xx is a wrong or expired code; anything else (network, 5xx, 429) is "try again".
      const status = error?.status ?? 0;
      return status >= 400 && status < 500 && status !== 429
        ? err("wrong_code")
        : err("verify_failed");
    },
    // Sign up and reset (B132): the API minted this session; Supabase keeps and refreshes it.
    async adoptSession({ accessToken, refreshToken }) {
      const { data, error } = await auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      return !error && data.session !== null;
    },
    async refreshSession() {
      // A failed refresh keeps the old token; it refreshes again on its own before it expires.
      await auth.refreshSession();
    },
    async getSession() {
      // An error here (bad saved session) means nobody is signed in: Welcome shows, fail closed.
      const { data } = await auth.getSession();
      return toSession(data.session);
    },
    async heldSession() {
      const text = await deviceStorage.getItem(storageKey);
      try {
        const held = heldSchema.safeParse(JSON.parse(text ?? "null"));
        return held.success
          ? { accessToken: held.data.access_token, userId: held.data.user.id }
          : null;
      } catch {
        return null;
      }
    },
    async hasSavedSession() {
      // The same keychain storage the client saves in.
      return (await deviceStorage.getItem(storageKey)) !== null;
    },
    onSessionChange(listener) {
      const { data } = auth.onAuthStateChange((event, session) => {
        // Null here is also "no network to refresh it"; `getSession` and the session store know which.
        if (event === "INITIAL_SESSION" && !session) return;
        listener(toSession(session));
      });
      return () => data.subscription.unsubscribe();
    },
    async signOut() {
      // "local": this phone only, so it clears the saved session even when the server call
      // fails; that error needs no handling. Signing out everywhere is Login & security (B44).
      await auth.signOut({ scope: "local" });
    },
  };
}
