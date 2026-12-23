// The app's one auth client, session and API client, built from config at startup.
import {
  type ApiClient,
  createApiClient,
  createSessionStore,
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

const client = createApiClient({
  baseUrl: config.EXPO_PUBLIC_API_URL,
  fetch: (input, init) => fetch(input, init),
  getAccessToken: () => sessionStore.accessToken(),
  onUnauthorized: (sentToken) => {
    void sessionStore.signOutIfToken(sentToken);
  },
  newId: randomUUID,
});

/** Calls a contract route as the signed-in person. A 401 signs them out. */
export const api: ApiClient = {
  call: (async (route, input) => {
    const result = await client.call(route, input);
    offlineSignal.seen(result);
    return result;
  }) as ApiClient["call"],
};
