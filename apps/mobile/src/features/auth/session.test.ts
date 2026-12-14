import { describe, expect, it } from "vitest";
import { createFakeAuthClient } from "./auth-client.fake";
import { APP_TABS, createSessionStore, screenFor } from "./session";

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
    // One list for every role: the tabs never depend on who signed in.
    expect(APP_TABS).toEqual(["today", "jobs", "money", "me"]);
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
    await auth.verifyCode("+15552140198" as never, "482917");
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
});
