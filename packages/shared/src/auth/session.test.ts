// Moved from apps/mobile/src/features/auth (B97, ADR 0016). The phone's screen choice
// (screenFor: Welcome or tabs) stays in the app; here the store's state is checked.

import { describe, expect, it, vi } from "vitest";
import { createApiClient, getHealth, type PhoneE164 } from "../index";
import type { AuthSession } from "./auth-client";
import { createFakeAuthClient } from "./auth-client.fake";
import { createSessionStore, onPersonLeaves } from "./session";

describe("session", () => {
  it("Given no saved session, when the app opens, then the person is signed out", async () => {
    const store = createSessionStore(createFakeAuthClient());
    expect(store.state().status).toBe("loading");
    await store.start();
    expect(store.state().status).toBe("signed_out");
  });

  it("Given a saved session, when the app opens, then the person is signed in", async () => {
    const store = createSessionStore(createFakeAuthClient({ signedIn: true }));
    await store.start();
    expect(store.state().status).toBe("signed_in");
  });

  // B1030, agent-os/specs/2027-01-02-0900-opening-the-app
  const HELD: AuthSession = { accessToken: "old-token", userId: "ann" };
  const opens = (getSession: () => Promise<AuthSession | null>, held: (AuthSession | null)[]) =>
    createSessionStore({
      ...createFakeAuthClient(),
      getSession,
      heldSession: async () => (held.length > 1 ? held.shift() : held[0]) ?? null,
    });

  it("Given a session the device holds, when the app opens, then the person is signed in before any answer", async () => {
    const store = opens(() => new Promise(() => undefined), [HELD]);
    void store.start();
    await vi.waitFor(() => expect(store.state()).toEqual({ status: "signed_in", session: HELD }));
  });

  it("Given that the refresh finds no network, then the person stays signed in; given that the session is over, then not", async () => {
    const offline = opens(async () => null, [HELD]);
    await offline.start();
    expect(offline.state().status).toBe("signed_in");

    let reads = 0;
    const locked = createSessionStore({
      ...createFakeAuthClient(),
      heldSession: async () => {
        reads += 1;
        if (reads > 1) throw new Error("locked");
        return HELD;
      },
    });
    await locked.start();
    expect(locked.state().status).toBe("signed_in");

    const over = opens(async () => null, [HELD, null]);
    await over.start();
    expect(over.state().status).toBe("signed_out");
  });

  it("Given a signed-in person, when they sign out, then the session ends and the store says signed out", async () => {
    const auth = createFakeAuthClient({ signedIn: true });
    const store = createSessionStore(auth);
    await store.start();
    const seen: string[] = [];
    store.subscribe(() => seen.push(store.state().status));
    await store.signOut();
    expect(store.state().status).toBe("signed_out");
    expect(seen).toContain("signed_out");
    expect(await auth.getSession()).toBeNull();
  });

  it("Given a person signs in with a code, when the session changes, then the store says signed in", async () => {
    const auth = createFakeAuthClient({ code: "482917" });
    const store = createSessionStore(auth);
    await store.start();
    await auth.verifyCode("+15552140198" as PhoneE164, "482917");
    expect(store.state().status).toBe("signed_in");
  });

  it("Given a signed-in person, when the API asks for the token, then it gets the session's access token, and null when signed out", async () => {
    const auth = createFakeAuthClient({ signedIn: true });
    const store = createSessionStore(auth);
    await store.start();
    expect(await store.accessToken()).toBe("fake-access-token");
    await store.signOut();
    expect(await store.accessToken()).toBeNull();
  });

  it("Given the API answers 401, when the client reads it, then the store signs the person out", async () => {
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
    await vi.waitFor(() => expect(store.state().status).toBe("signed_out"));
  });

  it("Given a 401 for an older token, when the person has signed in again, then the new session stays", async () => {
    const store = createSessionStore(createFakeAuthClient({ signedIn: true }));
    await store.start();
    await store.signOutIfToken("an-older-token");
    expect(store.state().status).toBe("signed_in");
  });

  it("Given signing out fails, when the person signs out, then the store still says signed out", async () => {
    const auth = createFakeAuthClient({ signedIn: true });
    auth.signOut = async () => {
      throw new Error("storage error");
    };
    const store = createSessionStore(auth);
    await store.start();
    await expect(store.signOut()).rejects.toThrow();
    expect(store.state().status).toBe("signed_out");
  });
});

// Spec: agent-os/specs/2026-12-22-2004-web-session-order (Shared session store: B394, B396)
describe("late answers of the auth client", () => {
  const ann: AuthSession = { accessToken: "a1", userId: "ann" };
  const dan: AuthSession = { accessToken: "d1", userId: "dan" };

  /** A promise the test settles by hand. */
  function byHand<T>() {
    let resolve: (value: T) => void = () => undefined;
    let reject: (error: Error) => void = () => undefined;
    const promise = new Promise<T>((yes, no) => {
      resolve = yes;
      reject = no;
    });
    return { promise, resolve: (value: T) => resolve(value), reject: (e: Error) => reject(e) };
  }

  /** A client whose events and answers the test sends by hand. */
  function heldClient() {
    let change: (session: AuthSession | null) => void = () => undefined;
    const read = byHand<AuthSession | null>();
    const signOut = byHand<void>();
    const store = createSessionStore({
      ...createFakeAuthClient(),
      onSessionChange: (listener) => {
        change = listener;
        return () => undefined;
      },
      getSession: () => read.promise,
      signOut: () => signOut.promise,
    });
    return { store, read, signOut, change: (session: AuthSession | null) => change(session) };
  }

  /** Ann is signed in and pressed sign out; the client has not answered. */
  async function annSigningOut() {
    const client = heldClient();
    client.read.resolve(ann);
    await client.store.start();
    const signingOut = client.store.signOut().catch(() => undefined);
    return { ...client, signingOut };
  }

  it.each(["OK", "an error"])(
    "Given a sign out on its way, when another person signs in before the client answers %s, then the store still says the new person is signed in",
    async (answer) => {
      const { store, change, signOut, signingOut } = await annSigningOut();
      change(dan);

      if (answer === "OK") signOut.resolve();
      else signOut.reject(new Error("network down"));
      await signingOut;

      expect(store.state()).toEqual({ status: "signed_in", session: dan });
    },
  );

  it("Given a sign out on its way, when the same person signs out and in again before the client answers, then the store still says signed in", async () => {
    const { store, change, signOut, signingOut } = await annSigningOut();
    const again = { accessToken: "a2", userId: "ann" };
    change(null);
    change(again);

    signOut.resolve();
    await signingOut;

    expect(store.state()).toEqual({ status: "signed_in", session: again });
  });

  it("Given start() is still reading the saved session, when another person signs in and then the read answers, then the store says the new person", async () => {
    const { store, change, read } = heldClient();
    const starting = store.start();
    change(dan);

    read.resolve(ann);
    await starting;

    expect(store.state()).toEqual({ status: "signed_in", session: dan });
  });

  it('Given start() is still reading, when a "no one" event comes and then the read answers a session, then the store says signed in', async () => {
    const { store, change, read } = heldClient();
    const starting = store.start();
    change(null);

    read.resolve(ann);
    await starting;

    expect(store.state()).toEqual({ status: "signed_in", session: ann });
  });
});

// Spec: agent-os/specs/2026-12-22-1130-offer-push-buttons (B361)
describe("onPersonLeaves", () => {
  it("Given a signed-in person, when the session refreshes, another person signs in and they sign out, then it runs once for each person who left", async () => {
    let change: (session: AuthSession | null) => void = () => undefined;
    const store = createSessionStore({
      ...createFakeAuthClient(),
      onSessionChange: (listener) => {
        change = listener;
        return () => undefined;
      },
    });
    const leave = vi.fn();
    const stop = onPersonLeaves(store, leave);
    await store.start();

    change({ accessToken: "a1", userId: "ann" });
    change({ accessToken: "a2", userId: "ann" });
    expect(leave).not.toHaveBeenCalled();
    change({ accessToken: "d1", userId: "dan" });
    expect(leave).toHaveBeenCalledTimes(1);
    change(null);
    expect(leave).toHaveBeenCalledTimes(2);
    stop();
    change({ accessToken: "a3", userId: "ann" });
    change(null);
    expect(leave).toHaveBeenCalledTimes(2);
  });
});
