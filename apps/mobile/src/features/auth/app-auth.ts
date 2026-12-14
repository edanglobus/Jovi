// The app's one auth client, session and API client, built from config at startup.
import { createApiClient } from "@jovi/shared";
import { randomUUID } from "expo-crypto";
import { config } from "../../config";
import { createSessionStore } from "./session";
import { createSupabaseAuthClient, unconfiguredAuthClient } from "./supabase-auth-client";

const url = config.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = config.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// No Supabase in config: sign-in fails closed (deny by default, config.md).
export const authClient =
  url && publishableKey ? createSupabaseAuthClient(url, publishableKey) : unconfiguredAuthClient;

export const sessionStore = createSessionStore(authClient);

/** Calls a contract route as the signed-in person. A 401 signs them out. */
export const api = createApiClient({
  baseUrl: config.EXPO_PUBLIC_API_URL,
  fetch: (input, init) => fetch(input, init),
  getAccessToken: () => sessionStore.accessToken(),
  onUnauthorized: (sentToken) => {
    void sessionStore.signOutIfToken(sentToken);
  },
  newId: randomUUID,
});
