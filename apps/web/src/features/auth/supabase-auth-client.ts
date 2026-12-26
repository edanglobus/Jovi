// AuthClient on Supabase for the owner web (login spec, B11), adopting the session the API's
// password log in answers (B134), and LiveJobs on Supabase
// Realtime on the same client (B122), so the channel carries the tab's session token. The only
// web file that imports supabase-js. Same calls as the phone adapter; the session lives in the tab
// only, or with "Stay logged in" (B118) in the API's HttpOnly cookie and an access token in memory.
// `session-owner.ts` alone says who is signed in (B396); this file is its way to supabase-js.
// One owner of the refresh token (B277): with the box ticked supabase-js auto refresh is stopped
// before it takes the session, so only the API's cookie refreshes; it starts again on tab-only
// and on any later box-off log in.
// The publishable key is public by design; RLS and the API protect data.
import { type AuthClient, type AuthSession, err, ok, stopAfter } from "@jovi/shared";
import {
  type AuthError,
  createClient,
  type Session,
  type SupabaseClient,
} from "@supabase/supabase-js";
import type { LiveJobs } from "./live-jobs";
import {
  createSessionOwner,
  type LogOutCardState,
  type OwnerClient,
  type SessionOwner,
} from "./session-owner";
import { createTabSession, type TabTokens } from "./tab-session";
import { createWebSessionApi, LIMIT_MS } from "./web-session";

const toSession = (session: Session | null): AuthSession | null =>
  session ? { accessToken: session.access_token, userId: session.user.id } : null;

const toNewSession = (session: Session | null) =>
  session && {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    userId: session.user.id,
  };

/** Tokens the API's password routes answer (B134). */
export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

/**
 * Keeps a session the API minted: false when it can't be kept. `remember` is the "Stay logged
 * in" box (B118). Same shape as the shared `SessionAdopter`, so the shared reset steps use it.
 */
export interface WebSessionAdopter {
  adoptSession(tokens: SessionTokens, options?: { remember?: boolean }): Promise<boolean>;
}

/** No Supabase in config: nothing is kept, log in fails closed. */
export const noSessionAdopter: WebSessionAdopter = { adoptSession: async () => false };

/** Asks for a new access token now (B275: after the business setup); false when it failed. */
export interface SessionRefresher {
  refreshSession(): Promise<boolean>;
}

/** No Supabase in config: nothing to refresh, the setup fails closed. */
export const noSessionRefresher: SessionRefresher = { refreshSession: async () => false };

/** What a 401 does to the tab's session, for the API client (B118, B394). */
export interface RememberedSession {
  isOn(): boolean;
  renewAfter401(): Promise<boolean>;
  /** Box off: ends the session of this token, if it is still the tab's. */
  endAfter401(sentToken: string | null): void;
}

export const noRememberedSession: RememberedSession = {
  isOn: () => false,
  renewAfter401: async () => false,
  endAfter401: () => undefined,
};

/** The small card in place of the app (B442), for React's useSyncExternalStore. */
export interface LogOutCardStore {
  state(): LogOutCardState;
  subscribe(listener: () => void): () => void;
}

export const noLogOutCard: LogOutCardStore = {
  state: () => null,
  subscribe: () => () => undefined,
};

/** A clear no (4xx), not "try again" (network, 5xx, 429). */
const isRefused = (error: AuthError | null) => {
  const status = error?.status ?? 0;
  return status >= 400 && status < 500 && status !== 429;
};

/**
 * A hung call would hold every later log in, or the Log out button. Too late is "no network" to
 * supabase-js: the session stays, and no code is called wrong (B696).
 */
const fetchWithLimit: typeof fetch = (input, init) =>
  stopAfter(
    LIMIT_MS,
    async (signal) => {
      // Read fetch at call time, so tests and polyfills can swap it.
      const answer = await fetch(input, { ...init, signal });
      // supabase-js reads the body with no limit of its own, so it has to be here first.
      await answer.clone().text();
      return answer;
    },
    init?.signal,
  );

/** Logs out at Supabase with these tokens only. False: the session may live on there. */
async function endAtSupabase(url: string, publishableKey: string, tokens: TabTokens) {
  // In memory: it never sees the tab, which may be the next person's by now.
  const { auth } = createClient(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: `jovi-log-out-${crypto.randomUUID()}`,
    },
    global: { fetch: fetchWithLimit },
  });
  /** supabase-js turns "session not found" into its own error with status 400: ended. */
  const logOut = async (accessToken: string) => {
    const { error } = await auth.admin.signOut(accessToken, "local");
    if (!error || error.name === "AuthSessionMissingError") return "ended";
    return error.status === 401 || error.status === 403 ? "token_refused" : "failed";
  };
  const isPast = tokens.expiresAt * 1000 <= Date.now();
  const first = isPast ? "token_refused" : await logOut(tokens.accessToken);
  if (first !== "token_refused") return first === "ended";
  const { data, error } = await auth.refreshSession({ refresh_token: tokens.refreshToken });
  if (!data.session) return isRefused(error);
  return (await logOut(data.session.access_token)) === "ended";
}

/** One Supabase client for the tab: sign in and the live jobs watch. */
export function createSupabaseWeb(
  url: string,
  publishableKey: string,
  options: { stayLoggedIn?: boolean } = {},
): {
  authClient: AuthClient;
  adopter: WebSessionAdopter;
  refresher: SessionRefresher;
  liveJobs: LiveJobs;
  remembered: RememberedSession;
  logOutCard: LogOutCardStore;
} {
  const pageKey = `jovi-page-${crypto.randomUUID()}`;
  // supabase-js's own default name, so sessions saved before B394 still open.
  const tab = createTabSession(`sb-${new URL(url).hostname.split(".")[0]}-auth-token`, pageKey);
  const supabase = createClient(url, publishableKey, {
    auth: {
      storage: tab.storage,
      storageKey: pageKey,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
    global: { fetch: fetchWithLimit },
  });
  const owner = createSessionOwner({
    client: {
      ...ownerClientOn(supabase),
      endAtSupabase: (tokens) => endAtSupabase(url, publishableKey, tokens),
    },
    api: createWebSessionApi(),
    tab,
    stayLoggedIn: options.stayLoggedIn === true,
  });
  supabase.auth.onAuthStateChange((event, session) => {
    // No session in another event only means that a read failed.
    if (session || event === "SIGNED_OUT") owner.tabChanged(toSession(session));
  });

  return {
    authClient: authClientOn(supabase, owner),
    adopter: {
      async adoptSession(tokens, adoptOptions) {
        const kept = await owner.logIn(adoptOptions?.remember === true, async () => {
          const { data, error } = await supabase.auth.setSession({
            access_token: tokens.accessToken,
            refresh_token: tokens.refreshToken,
          });
          return error ? null : toNewSession(data.session);
        });
        return kept !== null;
      },
    },
    refresher: {
      // Remembered: the API's cookie owns the refresh token (B277); else supabase-js does.
      async refreshSession() {
        if (owner.isRemembered()) return owner.renewCookie();
        const { data, error } = await supabase.auth.refreshSession();
        return !error && data.session !== null;
      },
    },
    liveJobs: liveJobsOn(supabase),
    remembered: {
      isOn: owner.isRemembered,
      renewAfter401: owner.renewAfter401,
      endAfter401: owner.endAfter401,
    },
    logOutCard: { state: owner.logOutCard, subscribe: owner.onChange },
  };
}

function ownerClientOn(supabase: SupabaseClient): Omit<OwnerClient, "endAtSupabase"> {
  let isStopped = false;
  return {
    // An error here (bad saved session) means nobody is signed in: log in shows, fail closed.
    readTab: async () => toSession((await supabase.auth.getSession()).data.session),
    async stopAutoRefresh() {
      // Wait for start up first: it adds the visible-again refresh that stop must remove.
      await supabase.auth.initialize();
      isStopped = true;
      await supabase.auth.stopAutoRefresh();
    },
    async resumeAutoRefresh() {
      if (!isStopped) return;
      isStopped = false;
      await supabase.auth.startAutoRefresh();
    },
    setRealtimeToken: (accessToken) => void supabase.realtime.setAuth(accessToken),
  };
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

function authClientOn(supabase: SupabaseClient, owner: SessionOwner): AuthClient {
  return {
    async sendCode(phone) {
      const { error } = await supabase.auth.signInWithOtp({ phone });
      return error ? err("send_failed") : ok(null);
    },
    async verifyCode(phone, code, options) {
      let isWrong = false;
      const session = await owner.logIn(options?.remember === true, async () => {
        const { data, error } = await supabase.auth.verifyOtp({ phone, token: code, type: "sms" });
        isWrong = isRefused(error);
        return error ? null : toNewSession(data.session);
      });
      if (session) return ok(session);
      return isWrong ? err("wrong_code") : err("verify_failed");
    },
    getSession: owner.read,
    onSessionChange: owner.onChange,
    /** The Log out button. A 401 never comes here: `RememberedSession`. */
    signOut: owner.logOut,
  };
}
