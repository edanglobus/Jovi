// The app's one auth client, session and API client, built from config at startup.
import {
  type ApiClient,
  createApiClient,
  createSessionStore,
  deleteMyAccount,
  onPersonLeaves,
  type SessionAdopter,
  unconfiguredAuthClient,
} from "@jovi/shared";
import { randomUUID } from "expo-crypto";
import { config } from "../../config";
import { createDeviceId } from "./device-id";
import { deviceStorage } from "./device-storage";
import { createOfflineSignal } from "./offline-signal";
import { createSignOut } from "./sign-out";
import { createSupabaseAuthClient } from "./supabase-auth-client";

const url = config.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = config.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// No Supabase in config: sign-in fails closed (deny by default, config.md).
const supabaseClient = url && publishableKey ? createSupabaseAuthClient(url, publishableKey) : null;
export const authClient = supabaseClient ?? unconfiguredAuthClient;
/** Keeps a session the API minted at sign up or reset (B132); never without Supabase. */
export const sessionAdopter: SessionAdopter = supabaseClient ?? { adoptSession: async () => false };

/** New claims now, e.g. after joining a business by invite (B38). */
export const refreshSession = async (): Promise<void> => {
  await supabaseClient?.refreshSession();
};

/** Is a session still saved on this phone (B512)? Yes without Supabase: then nothing is stopped. */
export const hasSavedSession = async (): Promise<boolean> =>
  (await supabaseClient?.hasSavedSession()) ?? true;

/** This install's one id (B262), sent by Log in and New password (B281). */
export const deviceId = createDeviceId(deviceStorage, randomUUID);

export const sessionStore = createSessionStore(authClient);

/** Sign out with the steps features add: before it, while signed in (onBeforeSignOut), and the wipes after it (onSignOut). */
export const signOutSteps = createSignOut(sessionStore);
export const onBeforeSignOut = signOutSteps.onBeforeSignOut;
export const onSignOut = signOutSteps.onSignOut;

/** Offline while the last API call found no network (F15): the tabs show the offline bar. */
export const offlineSignal = createOfflineSignal();

/** One up when the signed-in person leaves, so an answer to a call of theirs is known as late. */
let run = 0;
onPersonLeaves(sessionStore, () => {
  run += 1;
});

/** The saved log in stands, but there is no network to get a token that still works. */
class NoTokenYet extends Error {}

/** The token of who is signed in now. */
const tokenNow = () => {
  const state = sessionStore.state();
  return state.status === "signed_in" ? state.session.accessToken : null;
};

/** Nothing was sent, as with no network. */
const unsent = {
  ok: false,
  error: { code: "service_unavailable", message: "Can't reach the API" },
  isUnsent: true,
} as const;

/**
 * Calls a contract route as the signed-in person. A 401 signs them out. An answer that comes after
 * they left is dropped, OK or not, as on the web (B697): it answers `session_ended` with no status,
 * as a write may have worked.
 */
export const api: ApiClient = {
  call: (async (route, input) => {
    const mine = run;
    let isEndedHere = false;
    const client = createApiClient({
      baseUrl: config.EXPO_PUBLIC_API_URL,
      fetch: (url, init) => fetch(url, init),
      getAccessToken: async () => {
        const token = await sessionStore.accessToken();
        // Signed in, and no network to refresh the token: nothing goes out without one, or the 401 it
        // gets would look like a refusal and empty the page.
        if (run === mine && token === null && tokenNow() !== null) throw new NoTokenYet();
        // Never the next person's token on this person's call.
        return run === mine ? token : null;
      },
      onUnauthorized: (sentToken) => {
        isEndedHere = run === mine && sentToken !== null && sentToken === tokenNow();
        void sessionStore.signOutIfToken(sentToken);
      },
      newId: randomUUID,
    });
    const result = await client.call(route, input).catch((cause: unknown): typeof unsent => {
      if (!(cause instanceof NoTokenYet)) throw cause;
      return unsent;
    });
    offlineSignal.seen(result);
    // The call whose own token ended the session still answers its 401. Another late 401 may only say
    // that no token went out. A deleted account's answer says that the phone owes it a wipe, by user id.
    if (run === mine || isEndedHere || route.id === deleteMyAccount.id) return result;
    return { ok: false, error: { code: "session_ended", message: "The session ended" } };
  }) as ApiClient["call"],
};
