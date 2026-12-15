// AuthClient on Supabase phone OTP for the owner web (login spec, B11), and LiveJobs on Supabase
// Realtime on the same client (B122), so the channel carries the tab's session token. The only
// web file that imports supabase-js. Same calls as the phone adapter; the session lives in the tab only.
// The publishable key is public by design; RLS and the API protect data.
import { type AuthClient, type AuthSession, err, ok } from "@jovi/shared";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import type { LiveJobs } from "./live-jobs";
import { tabStorage } from "./tab-storage";

const toSession = (session: Session | null): AuthSession | null =>
  session ? { accessToken: session.access_token, userId: session.user.id } : null;

/** One Supabase client for the tab: sign in and the live jobs watch. */
export function createSupabaseWeb(
  url: string,
  publishableKey: string,
): { authClient: AuthClient; liveJobs: LiveJobs } {
  const supabase = createClient(url, publishableKey, {
    auth: {
      storage: tabStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
    // Read fetch at call time, so tests and polyfills can swap it.
    global: { fetch: (input, init) => fetch(input, init) },
  });

  return { authClient: authClientOn(supabase), liveJobs: liveJobsOn(supabase) };
}

function liveJobsOn(supabase: SupabaseClient): LiveJobs {
  return {
    watch(businessId, { onChange, onStatus }) {
      let stopped = false;
      onStatus("connecting");
      const channel = supabase
        .channel(`jobs:${businessId}`)
        .on(
          "postgres_changes",
          // jobs.board_changes: one signal row per business, no personal data (ADR 0011).
          {
            event: "*",
            schema: "jobs",
            table: "board_changes",
            filter: `business_id=eq.${businessId}`,
          },
          // Never pass the row on: the dashboard asks the API again.
          () => {
            if (!stopped) onChange();
          },
        )
        .subscribe((status) => {
          if (!stopped) onStatus(status === "SUBSCRIBED" ? "live" : "down");
        });
      return () => {
        stopped = true;
        void supabase.removeChannel(channel);
      };
    },
  };
}

function authClientOn(supabase: SupabaseClient): AuthClient {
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
      // An error here (bad saved session) means nobody is signed in: log in shows, fail closed.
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
      // "local": this tab only, so the saved session goes even when the server call fails.
      // Signing out everywhere is Login & security (B44).
      await supabase.auth.signOut({ scope: "local" });
    },
  };
}
