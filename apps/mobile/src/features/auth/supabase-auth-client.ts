// AuthClient on Supabase phone OTP (login spec, B11). The only file that imports supabase-js.
// The anon key is public by design; RLS and the API protect data.
import { type AuthClient, type AuthSession, err, ok, type SessionAdopter } from "@jovi/shared";
import { createClient, type Session } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { AppState } from "react-native";
import { createChunkedStorage } from "./chunked-storage";

/** Gets a new access token now, so claims the API just changed (a joined business) show. */
export interface SessionRefresher {
  refreshSession(): Promise<void>;
}

const toSession = (session: Session | null): AuthSession | null =>
  session ? { accessToken: session.access_token, userId: session.user.id } : null;

export function createSupabaseAuthClient(
  url: string,
  publishableKey: string,
): AuthClient & SessionAdopter & SessionRefresher {
  const supabase = createClient(url, publishableKey, {
    auth: {
      // The session stays in the keychain or keystore, never AsyncStorage.
      storage: createChunkedStorage(SecureStore),
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  // Supabase's advice for apps: refresh tokens only while the app is in front.
  AppState.addEventListener("change", (state) => {
    if (state === "active") supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });

  return {
    async sendCode(phone) {
      const { error } = await supabase.auth.signInWithOtp({ phone });
      return error ? err("send_failed") : ok(null);
    },
    async verifyCode(phone, code) {
      const { data, error } = await supabase.auth.verifyOtp({ phone, token: code, type: "sms" });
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
      const { data, error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      return !error && data.session !== null;
    },
    async refreshSession() {
      // A failed refresh keeps the old token; it refreshes again on its own before it expires.
      await supabase.auth.refreshSession();
    },
    async getSession() {
      // An error here (bad saved session) means nobody is signed in: Welcome shows, fail closed.
      const { data } = await supabase.auth.getSession();
      return toSession(data.session);
    },
    onSessionChange(listener) {
      const { data } = supabase.auth.onAuthStateChange((_event, session) =>
        listener(toSession(session)),
      );
      return () => data.subscription.unsubscribe();
    },
    async signOut() {
      // "local": this phone only, so it clears the saved session even when the server call
      // fails; that error needs no handling. Signing out everywhere is Login & security (B44).
      await supabase.auth.signOut({ scope: "local" });
    },
  };
}
