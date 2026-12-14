import type { PhoneE164 } from "@jovi/shared";
import { createApiClient, getHealth } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createFakeAuthClient } from "./auth-client.fake";
import { createSessionStore, screenFor } from "./session";

describe("session", () => {
  it("Given no saved session, when the app opens, then the person sees Welcome", async () => {
    const store = createSessionStore(createFakeAuthClient());
    expect(screenFor(store.state())).toBe("loading");
    await store.start();
    expect(screenFor(store.state())).toBe("welcome");
  });

  it("Given a saved session, when the app opens, then the person sees the tabs Today, Jobs, Money and Me, the same for owner and tech", async () => {
    const store = createSessionStore(createFakeAuthClient({ signedIn: true }));
    await store.start();
    expect(screenFor(store.state())).toBe("tabs");
    // Which tabs, the same for every role: shell/tabs.test.ts
  });

  it("Given a signed-in person, when they tap Sign out in Me, then the session ends and Welcome shows", async () => {
    const auth = createFakeAuthClient({ signedIn: true });
    const store = createSessionStore(auth);
    await store.start();
    const seen: string[] = [];
    store.subscribe(() => seen.push(screenFor(store.state())));
    await store.signOut();
    expect(screenFor(store.state())).toBe("welcome");
    expect(seen).toContain("welcome");
    expect(await auth.getSession()).toBeNull();
  });

  it("Given a person signs in with a code, when the session changes, then the tabs show", async () => {
    const auth = createFakeAuthClient({ code: "482917" });
    const store = createSessionStore(auth);
    await store.start();
    await auth.verifyCode("+15552140198" as PhoneE164, "482917");
    expect(screenFor(store.state())).toBe("tabs");
  });

  it("Given a signed-in person, when the API asks for the token, then it gets the session's access token, and null when signed out", async () => {
    const auth = createFakeAuthClient({ signedIn: true });
    const store = createSessionStore(auth);
    await store.start();
    expect(await store.accessToken()).toBe("fake-access-token");
    await store.signOut();
    expect(await store.accessToken()).toBeNull();
  });

  it("Given the API answers 401, when the client reads it, then the app signs the person out", async () => {
    const store = createSessionStore(createFakeAuthClient({ signedIn: true }));
    await store.start();
    const unauthorized = async () =>
      new Response(JSON.stringify({ error: { code: "unauthorized", message: "Sign in" } }), {
        status: 401,
      });
    const client = createApiClient({
      baseUrl: "https://api.test",
      fetch: unauthorized,
      getAccessToken: () => store.accessToken(),
      onUnauthorized: (token) => void store.signOutIfToken(token),
      newId: () => crypto.randomUUID(),
    });
    await client.call(getHealth, {});
    await Promise.resolve();
    expect(screenFor(store.state())).toBe("welcome");
  });

  it("Given a 401 for an older token, when the person has signed in again, then the new session stays", async () => {
    const store = createSessionStore(createFakeAuthClient({ signedIn: true }));
    await store.start();
    await store.signOutIfToken("an-older-token");
    expect(screenFor(store.state())).toBe("tabs");
  });

  it("Given signing out fails, when the person taps Sign out, then Welcome still shows", async () => {
    const auth = createFakeAuthClient({ signedIn: true });
    auth.signOut = async () => {
      throw new Error("storage error");
    };
    const store = createSessionStore(auth);
    await store.start();
    await expect(store.signOut()).rejects.toThrow();
    expect(screenFor(store.state())).toBe("welcome");
  });
});
