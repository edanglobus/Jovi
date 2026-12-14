// AuthClient on Supabase phone OTP (login spec, B11). The only file that imports supabase-js.
// The anon key is public by design; RLS and the API protect data.
import { err, ok } from "@jovi/shared";
import { createClient, type Session } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { AppState, Platform } from "react-native";
import type { AuthClient, AuthSession } from "./auth-client";
import { createChunkedStorage } from "./chunked-storage";

const toSession = (session: Session | null): AuthSession | null =>
  session ? { accessToken: session.access_token, userId: session.user.id } : null;

export function createSupabaseAuthClient(url: string, publishableKey: string): AuthClient {
  const supabase = createClient(url, publishableKey, {
    auth: {
      // Phones keep the session in the keychain or keystore, never AsyncStorage. The owner web
      // build uses supabase-js's own browser storage.
      ...(Platform.OS === "web" ? {} : { storage: createChunkedStorage(SecureStore) }),
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  // Supabase's advice for apps: refresh tokens only while the app is in front.
  if (Platform.OS !== "web") {
    AppState.addEventListener("change", (state) => {
      if (state === "active") supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
  }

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

/** No Supabase in config: every sign-in fails closed and nobody is signed in. */
export const unconfiguredAuthClient: AuthClient = {
  sendCode: async () => err("send_failed"),
  verifyCode: async () => err("verify_failed"),
  getSession: async () => null,
  onSessionChange: () => () => undefined,
  signOut: async () => undefined,
};
