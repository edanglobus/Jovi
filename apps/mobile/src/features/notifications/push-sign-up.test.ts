// Spec: agent-os/specs/2026-12-22-0900-phone-push-signup (B359): the phone side of real push.
// Plain TS with the fake PushDevice; register and remove stand in for api.call of
// registerPushToken and removePushToken (they reject when the save fails or finds no network).
import {
  type AuthClient,
  type AuthSession,
  createSessionStore,
  pushChannels,
  registerPushToken,
  removePushToken,
  unconfiguredAuthClient,
} from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type FakePushDevice, fakePushDevice, fakeToken } from "./fake-push-device";
import { explainerAnswer } from "./permission";
import type { PushSignUpDeps } from "./push-sign-up";

// Loaded per test, so each test fails on its own while the module is missing.
const load = () => import("./push-sign-up");
const loadPort = () => import("./push-device");

/** A save or remove that answers 204. */
const saved = async (_token: string): Promise<void> => undefined;
/** A call that never answers (slow network). */
const never = (): void => undefined;

/** A call that answers only when the test opens it. */
function held() {
  let open: () => void = never;
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { promise, open: () => open() };
}

function setUp(device: FakePushDevice = fakePushDevice(), timeoutMs = 3000) {
  const register = vi.fn(saved);
  const remove = vi.fn(saved);
  return { device, register, remove, timeoutMs, isSignedIn: () => true };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Android channels", () => {
  it("Given the app starts on Android, when sign-up runs, then every entry of pushChannels is set on the phone with the same id, name and importance, before any token is asked", async () => {
    const { createPushSignUp } = await load();
    const deps = setUp();
    const pushSignUp = createPushSignUp(deps);

    await pushSignUp.channels();
    await pushSignUp.signUp();

    expect(deps.device.channels).toEqual(
      Object.entries(pushChannels).map(([id, channel]) => ({ id, ...channel })),
    );
    const lastChannel = Math.max(
      ...deps.device.calls.flatMap((call, i) => (call.startsWith("setChannel") ? [i] : [])),
    );
    expect(lastChannel).toBeLessThan(deps.device.calls.indexOf("token"));
  });

  it("Given pushChannels, when the channels are set, then job_offers is max, jobs is high and updates is default (the ids the API sends in channelId)", async () => {
    const { createPushSignUp } = await load();
    const deps = setUp();

    await createPushSignUp(deps).channels();

    const importance = Object.fromEntries(deps.device.channels.map((c) => [c.id, c.importance]));
    expect(importance).toEqual({ job_offers: "max", jobs: "high", updates: "default" });
  });
});

// Spec: agent-os/specs/2026-12-22-1130-offer-push-buttons (B361)
describe("Offer push buttons", () => {
  it('Given a signed-in person, when sign-up runs, then the category `job_offer` is set with "Accept" then "Can\'t", both opening the app and both asking to unlock', async () => {
    const { createPushSignUp } = await load();
    const deps = setUp();
    const pushSignUp = createPushSignUp(deps);

    await pushSignUp.channels();
    await pushSignUp.signUp();

    expect(deps.device.buttons).toEqual([
      {
        category: "job_offer",
        buttons: [
          { id: "accept", label: "Accept", opensApp: true, needsUnlock: true },
          { id: "decline", label: "Can't", opensApp: true, needsUnlock: true },
        ],
      },
    ]);
  });

  it("Given setting the buttons fails, when sign-up runs, then the token is still saved and only the error's name is logged", async () => {
    const { createPushSignUp } = await load();
    const warn = vi.spyOn(console, "warn").mockImplementation(never);
    const deps = setUp(
      fakePushDevice({ buttonsFail: new TypeError("no category module for job_offer") }),
    );
    const pushSignUp = createPushSignUp(deps);

    await expect(pushSignUp.channels()).resolves.toBeUndefined();
    await pushSignUp.signUp();

    expect(deps.device.calls).toContain("setButtons:job_offer");
    expect(deps.device.channels).toHaveLength(Object.keys(pushChannels).length);
    expect(deps.register.mock.calls).toEqual([[fakeToken]]);
    expect(warn.mock.calls).toEqual([[expect.any(String), "TypeError"]]);
    expect(JSON.stringify(warn.mock.calls)).not.toContain("no category module");
  });
});

describe("Save the token", () => {
  it("Given a signed-in person and the phone allows notifications, when the tabs open (app start or right after log in), then the phone's Expo token is saved once with registerPushToken", async () => {
    const { createPushSignUp } = await load();
    const deps = setUp();

    await createPushSignUp(deps).signUp();

    expect(deps.register.mock.calls).toEqual([[fakeToken]]);
  });

  it("Given the token was saved in this run, when sign-up runs again (app back to the front), then no second save is sent for the same token", async () => {
    const { createPushSignUp } = await load();
    const deps = setUp();
    const pushSignUp = createPushSignUp(deps);
    await pushSignUp.signUp();

    await pushSignUp.signUp();

    expect(deps.register).toHaveBeenCalledTimes(1);
  });

  it("Given the phone never asked or said no, when sign-up runs, then the phone is not asked, no token is read and nothing is saved", async () => {
    const { createPushSignUp } = await load();
    for (const permission of ["undetermined", "denied"] as const) {
      const deps = setUp(fakePushDevice({ permission }));

      await createPushSignUp(deps).signUp();

      expect(deps.device.asked, permission).toBe(0);
      expect(deps.device.tokenReads, permission).toBe(0);
      expect(deps.register, permission).not.toHaveBeenCalled();
    }
  });

  it('Given the explainer, when the person taps "Turn on notifications" and the phone says yes, then the token is saved at once', async () => {
    const { createPushSignUp } = await load();
    const deps = setUp(fakePushDevice({ permission: "undetermined", answer: "granted" }));
    const pushSignUp = createPushSignUp(deps);

    let saving: Promise<void> | undefined;
    await explainerAnswer("turn_on", deps.device, () => {
      saving = pushSignUp.signUp();
      return saving;
    });
    await saving;

    expect(deps.device.asked).toBe(1);
    expect(deps.register.mock.calls).toEqual([[fakeToken]]);
  });

  it("Given notifications were turned on in the phone's settings, when the app comes back to the front, then the token is saved", async () => {
    const { createPushSignUp } = await load();
    const deps = setUp(fakePushDevice({ permission: "denied" }));
    const pushSignUp = createPushSignUp(deps);
    await pushSignUp.signUp();
    deps.device.permission = "granted";

    await pushSignUp.signUp();

    expect(deps.register.mock.calls).toEqual([[fakeToken]]);
  });

  it("Given a simulator or emulator (not a real phone), when sign-up runs, then no token is read and nothing is saved", async () => {
    const { createPushSignUp } = await load();
    const deps = setUp(fakePushDevice({ realPhone: false }));

    await createPushSignUp(deps).signUp();

    expect(deps.device.tokenReads).toBe(0);
    expect(deps.register).not.toHaveBeenCalled();
  });

  it('Given an app built before expo-notifications (no native module), when the permission or sign-up runs, then the permission is "can\'t tell" and nothing is asked, read or saved', async () => {
    const { createPushSignUp } = await load();
    const { unavailablePushDevice } = await loadPort();
    const ask = vi.spyOn(unavailablePushDevice, "ask");
    const token = vi.spyOn(unavailablePushDevice, "token");
    const register = vi.fn(saved);
    const pushSignUp = createPushSignUp({ ...setUp(), device: unavailablePushDevice, register });

    const status = await unavailablePushDevice.status();
    await pushSignUp.channels();
    await pushSignUp.signUp();

    expect(status).toBe("unavailable");
    expect(unavailablePushDevice.isRealPhone()).toBe(false);
    expect(ask).not.toHaveBeenCalled();
    expect(token).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
  });

  it("Given the phone can't give a token, or the save fails or finds no network, when sign-up runs, then nothing throws and the next start tries again", async () => {
    const { createPushSignUp } = await load();
    const noToken = setUp(fakePushDevice({ give: new Error("no Firebase project") }));
    const failed = setUp();
    failed.register.mockRejectedValue(new Error("server_error"));
    const offline = setUp();
    offline.register.mockRejectedValue(new TypeError("Network request failed"));

    for (const deps of [noToken, failed, offline]) {
      await expect(createPushSignUp(deps).signUp()).resolves.toBeUndefined();
    }
    noToken.device.give = fakeToken;
    failed.register.mockResolvedValue(undefined);
    offline.register.mockResolvedValue(undefined);
    for (const deps of [noToken, failed, offline]) {
      await createPushSignUp(deps).signUp();
    }

    expect(noToken.register.mock.calls).toEqual([[fakeToken]]);
    expect(failed.register.mock.calls).toEqual([[fakeToken], [fakeToken]]);
    expect(offline.register.mock.calls).toEqual([[fakeToken], [fakeToken]]);
  });

  it("Given a token, when sign-up saves it or fails, then the token is never logged and never written to device storage", async () => {
    const { createPushSignUp } = await load();
    const said: unknown[] = [];
    for (const level of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        said.push(...args);
      });
    }
    const localStorageSet = vi.fn();
    vi.stubGlobal("localStorage", { setItem: localStorageSet, getItem: () => null });
    const saved = setUp();
    const failed = setUp();
    failed.register.mockRejectedValue(new Error(`bad token ${fakeToken}`));
    failed.remove.mockRejectedValue(new Error(`bad token ${fakeToken}`));

    for (const deps of [saved, failed]) {
      const pushSignUp = createPushSignUp(deps);
      await pushSignUp.signUp();
      await pushSignUp.beforeSignOut();
    }

    expect(saved.register).toHaveBeenCalled();
    expect(failed.register).toHaveBeenCalled();
    expect(JSON.stringify(said.map(String))).not.toContain("abcdefghij0123456789");
    expect(localStorageSet).not.toHaveBeenCalled();
    const source = readSource("features/notifications/push-sign-up.ts");
    for (const storage of [
      "deviceStorage",
      "expo-secure-store",
      "AsyncStorage",
      "expo-file-system",
    ]) {
      expect(source).not.toContain(storage);
    }
    vi.unstubAllGlobals();
  });
});

describe("Remove the token on sign out", () => {
  // The order of auth's createSignOut (before steps, session ends, wipes; a failed step never
  // stops it), tested in auth/sign-out.test.ts. Spelled out here: a feature may not import
  // another feature's sign-out.ts, and the auth door pulls in React Native.
  function signOutWith(beforeSignOut: () => Promise<void>, seen: string[]) {
    return {
      async signOut() {
        await Promise.allSettled([beforeSignOut()]);
        seen.push("session ended");
        seen.push("wiped");
      },
    };
  }

  it("Given a saved token, when the person signs out, then removePushToken is called with it before the session ends, and the sign out finishes", async () => {
    const { createPushSignUp } = await load();
    const seen: string[] = [];
    const deps = setUp();
    deps.remove.mockImplementation(async (token) => {
      seen.push(`removed ${token}`);
    });
    const pushSignUp = createPushSignUp(deps);
    await pushSignUp.signUp();

    await signOutWith(pushSignUp.beforeSignOut, seen).signOut();

    expect(seen).toEqual([`removed ${fakeToken}`, "session ended", "wiped"]);
  });

  it("Given no save worked in this app run (restarted and the save fails, its answer was lost, permission now off, sign-up never ran), when the person signs out, then the phone's token is still read, without asking the phone, and removed", async () => {
    const { createPushSignUp } = await load();
    const saveFails = setUp();
    saveFails.register.mockRejectedValue(new TypeError("Network request failed"));
    const permissionOff = setUp(fakePushDevice({ permission: "denied" }));
    // The server saved it, the answer never reached the phone.
    const answerLost = setUp();
    const onServer = new Set<string>();
    answerLost.register.mockImplementation(async (token) => {
      onServer.add(token);
      throw new TypeError("Network request failed");
    });
    answerLost.remove.mockImplementation(async (token) => {
      onServer.delete(token);
    });
    const neverRan = setUp();

    for (const deps of [saveFails, permissionOff, answerLost, neverRan]) {
      const seen: string[] = [];
      const pushSignUp = createPushSignUp(deps);
      if (deps !== neverRan) await pushSignUp.signUp();

      await signOutWith(pushSignUp.beforeSignOut, seen).signOut();

      expect(deps.remove.mock.calls).toEqual([[fakeToken]]);
      expect(deps.device.asked).toBe(0);
      expect(seen).toEqual(["session ended", "wiped"]);
    }
    expect(onServer.size).toBe(0);
  });

  it("Given a phone with no token to give (simulator, old build, a read that fails), when the person signs out, then no remove is sent and the sign out does not wait", async () => {
    const { createPushSignUp } = await load();
    const { unavailablePushDevice } = await loadPort();
    vi.useFakeTimers();
    for (const device of [
      fakePushDevice({ realPhone: false }),
      unavailablePushDevice,
      fakePushDevice({ give: new Error("no Firebase project") }),
    ]) {
      const remove = vi.fn(saved);
      const pushSignUp = createPushSignUp({ ...setUp(), device, remove });
      await pushSignUp.signUp();
      const seen: string[] = [];

      // The fake clock never moves: this ends only if nothing waits for the cap.
      await signOutWith(pushSignUp.beforeSignOut, seen).signOut();

      expect(seen).toEqual(["session ended", "wiped"]);
      expect(remove).not.toHaveBeenCalled();
    }
  });

  it("Given the remove fails, finds no network or takes more than 3 s, when the person signs out, then they are still signed out and the wipes still run", async () => {
    const { createPushSignUp } = await load();
    const failed = setUp();
    failed.remove.mockRejectedValue(new Error("server_error"));
    const offline = setUp();
    offline.remove.mockRejectedValue(new TypeError("Network request failed"));
    const slow = setUp();
    slow.remove.mockImplementation(() => new Promise<void>(never));
    const results: string[][] = [];

    for (const deps of [failed, offline]) {
      const seen: string[] = [];
      const pushSignUp = createPushSignUp(deps);
      await pushSignUp.signUp();
      await signOutWith(pushSignUp.beforeSignOut, seen).signOut();
      results.push(seen);
    }
    const seen: string[] = [];
    const pushSignUp = createPushSignUp(slow);
    await pushSignUp.signUp();
    vi.useFakeTimers();
    const signingOut = signOutWith(pushSignUp.beforeSignOut, seen).signOut();
    await vi.advanceTimersByTimeAsync(2999);
    expect(seen).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    await signingOut;
    results.push(seen);

    expect(results).toEqual([
      ["session ended", "wiped"],
      ["session ended", "wiped"],
      ["session ended", "wiped"],
    ]);
  });

  it("Given a person signed out, when another person logs in on the same phone, then the same token is saved again for them", async () => {
    const { createPushSignUp } = await load();
    const deps = setUp();
    const pushSignUp = createPushSignUp(deps);
    await pushSignUp.signUp();
    await signOutWith(pushSignUp.beforeSignOut, []).signOut();
    pushSignUp.endRun();

    await pushSignUp.signUp();

    expect(deps.register.mock.calls).toEqual([[fakeToken], [fakeToken]]);
  });
});

describe("Overlapping sign-ups", () => {
  it("Given a save on its way, when sign-up runs again before it ends (tabs open and app to the front), then one save is sent and both wait for it", async () => {
    const { createPushSignUp } = await load();
    const deps = setUp();
    const save = held();
    deps.register.mockImplementation(() => save.promise);
    const pushSignUp = createPushSignUp(deps);

    const both = Promise.all([pushSignUp.signUp(), pushSignUp.signUp()]);
    await vi.waitFor(() => expect(deps.register).toHaveBeenCalled());
    const third = pushSignUp.signUp();
    save.open();
    await Promise.all([both, third]);

    expect(deps.register.mock.calls).toEqual([[fakeToken]]);
  });
});

describe("Sign-ups that got stuck or came too early", () => {
  it("Given a permission read, token read or save that never ends, when sign-up runs again after 10 s, then it tries again and the token is saved", async () => {
    const { createPushSignUp } = await load();
    vi.useFakeTimers();
    const stuckStatus = setUp();
    vi.spyOn(stuckStatus.device, "status").mockImplementationOnce(() => new Promise(never));
    const stuckRead = setUp();
    vi.spyOn(stuckRead.device, "token").mockImplementationOnce(() => new Promise(never));
    const stuckSave = setUp();
    stuckSave.register.mockImplementationOnce(() => new Promise<void>(never));

    for (const deps of [stuckStatus, stuckRead, stuckSave]) {
      const pushSignUp = createPushSignUp(deps);
      const first = pushSignUp.signUp();
      await vi.advanceTimersByTimeAsync(10_000);
      await first;
      deps.register.mockClear();

      await pushSignUp.signUp();

      expect(deps.register.mock.calls).toEqual([[fakeToken]]);
    }
  });

  it('Given a sign-up that already read "not granted", when the explainer\'s yes starts another before it ends, then the token is still saved', async () => {
    const { createPushSignUp } = await load();
    const deps = setUp();
    const answer = held();
    vi.spyOn(deps.device, "status").mockImplementationOnce(async () => {
      await answer.promise;
      return "undetermined";
    });
    const pushSignUp = createPushSignUp(deps);

    const all = [pushSignUp.signUp(), pushSignUp.signUp(), pushSignUp.signUp()];
    answer.open();
    await Promise.all(all);

    expect(deps.register.mock.calls).toEqual([[fakeToken]]);
  });
});

describe("Sign out while a save is on its way", () => {
  it("Given a save on its way, when the person signs out, then the save is awaited and its token removed before the session ends", async () => {
    const { createPushSignUp } = await load();
    const seen: string[] = [];
    const deps = setUp();
    const save = held();
    deps.register.mockImplementation(async () => {
      await save.promise;
      seen.push("saved");
    });
    deps.remove.mockImplementation(async () => {
      seen.push("removed");
    });
    const pushSignUp = createPushSignUp(deps);
    void pushSignUp.signUp();
    await vi.waitFor(() => expect(deps.register).toHaveBeenCalled());

    const signingOut = pushSignUp.beforeSignOut().then(() => seen.push("session ended"));
    save.open();
    await signingOut;

    expect(seen).toEqual(["saved", "removed", "session ended"]);
  });

  it("Given a save and a remove that together take more than 3 s, when the person signs out, then the sign out waits 3 s in all, the remove is sent within them and none after that", async () => {
    const { createPushSignUp } = await load();
    vi.useFakeTimers();
    const slowRemove = setUp();
    slowRemove.register.mockImplementation(() => new Promise((ok) => setTimeout(ok, 2000)));
    slowRemove.remove.mockImplementation(() => new Promise<void>(never));
    const slowSave = setUp();
    const save = held();
    slowSave.register.mockImplementation(() => save.promise);
    slowSave.remove.mockImplementation(() => new Promise<void>(never));

    for (const deps of [slowRemove, slowSave]) {
      const pushSignUp = createPushSignUp(deps);
      void pushSignUp.signUp();
      await vi.advanceTimersByTimeAsync(0);
      const ended = vi.fn();
      void pushSignUp.beforeSignOut().then(ended);
      await vi.advanceTimersByTimeAsync(2999);
      expect(ended).not.toHaveBeenCalled();
      expect(deps.remove.mock.calls).toEqual([[fakeToken]]);
      await vi.advanceTimersByTimeAsync(1);
      expect(ended).toHaveBeenCalled();
    }
    save.open();
    await vi.advanceTimersByTimeAsync(0);

    expect(slowRemove.remove).toHaveBeenCalledTimes(1);
    expect(slowSave.remove).toHaveBeenCalledTimes(1);
  });

  it("Given sign out started, when sign-up runs or was still reading the token, then no new save is sent and the token being read is awaited and removed", async () => {
    const { createPushSignUp } = await load();
    const deps = setUp();
    const pushSignUp = createPushSignUp(deps);
    await pushSignUp.signUp();
    const remove = held();
    deps.remove.mockImplementation(() => remove.promise);
    const reading = setUp();
    const token = held();
    const read = vi.spyOn(reading.device, "token").mockImplementation(async () => {
      await token.promise;
      return fakeToken;
    });
    const stillReading = createPushSignUp(reading);

    const signingOut = pushSignUp.beforeSignOut();
    await pushSignUp.signUp();
    remove.open();
    await signingOut;
    await pushSignUp.signUp();
    const signingUp = stillReading.signUp();
    await vi.waitFor(() => expect(read).toHaveBeenCalled());
    const readingOut = stillReading.beforeSignOut();
    token.open();
    await Promise.all([signingUp, readingOut]);

    expect(deps.register).toHaveBeenCalledTimes(1);
    expect(reading.register).not.toHaveBeenCalled();
    expect(read).toHaveBeenCalledTimes(1);
    expect(reading.remove.mock.calls).toEqual([[fakeToken]]);
  });

  it("Given a token read that takes more than 3 s, when the person signs out, then the sign out waits 3 s in all and no remove is sent after that", async () => {
    const { createPushSignUp } = await load();
    vi.useFakeTimers();
    const deps = setUp();
    const token = held();
    vi.spyOn(deps.device, "token").mockImplementation(async () => {
      await token.promise;
      return fakeToken;
    });
    const ended = vi.fn();

    void createPushSignUp(deps).beforeSignOut().then(ended);
    await vi.advanceTimersByTimeAsync(2999);
    expect(ended).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(ended).toHaveBeenCalled();
    token.open();
    await vi.advanceTimersByTimeAsync(0);

    expect(deps.remove).not.toHaveBeenCalled();
  });
});

const personA = { accessToken: "a1", userId: "person-a" } as AuthSession;
const personB = { accessToken: "b1", userId: "person-b" } as AuthSession;

/** The app's wiring: a real session store, and the sign-out steps run as auth runs them. */
async function appWith(
  deps: PushSignUpDeps,
  endSession?: () => Promise<void>,
  // Is a session still saved on the phone (B512)? Yes: only the B388 and B495 steps can stop.
  hasSavedSession: () => Promise<boolean> = async () => true,
) {
  const { createPushSignUp, followSignedInRun } = await load();
  let change: (session: AuthSession | null) => void = never;
  const auth: AuthClient = {
    ...unconfiguredAuthClient,
    getSession: async () => null,
    onSessionChange: (listener) => {
      change = listener;
      return never;
    },
    signOut: async () => undefined,
  };
  const session = createSessionStore(auth);
  await session.start();
  let before = saved.bind(null, "");
  let after = saved.bind(null, "");
  const wired = { ...deps, isSignedIn: () => session.state().status === "signed_in" };
  const pushSignUp = createPushSignUp(wired);
  followSignedInRun(pushSignUp, {
    session,
    hasSavedSession,
    onBeforeSignOut: (step) => {
      before = step;
    },
    onSignOut: (step) => {
      after = step;
    },
  });
  return {
    pushSignUp,
    session,
    change: (next: AuthSession | null) => change(next),
    async signOut() {
      await before();
      try {
        await (endSession ?? session.signOut)();
      } finally {
        await after();
      }
    },
  };
}

describe("The signed-in run ends", () => {
  it("Given a saved token, when a 401 signs person A out (no before step) and person B logs in, then the token is saved again for B", async () => {
    const deps = setUp();
    const app = await appWith(deps);
    app.change(personA);
    await app.pushSignUp.signUp();

    await app.session.signOutIfToken(personA.accessToken);
    app.change(personB);
    await app.pushSignUp.signUp();

    expect(deps.register.mock.calls).toEqual([[fakeToken], [fakeToken]]);
  });

  it("Given a saved token, when the session turns into another person's or ends by itself, then the token is saved again; a refreshed session of the same person sends nothing", async () => {
    const deps = setUp();
    const app = await appWith(deps);
    app.change(personA);
    await app.pushSignUp.signUp();

    app.change({ ...personA, accessToken: "a2" });
    await app.pushSignUp.signUp();
    expect(deps.register).toHaveBeenCalledTimes(1);

    app.change(personB);
    await app.pushSignUp.signUp();
    expect(deps.register).toHaveBeenCalledTimes(2);

    app.change(null);
    app.change(personB);
    await app.pushSignUp.signUp();
    expect(deps.register).toHaveBeenCalledTimes(3);
  });

  it("Given a save still on its way when the run ends, when person B logs in, then B gets their own save and the late one counts for no one", async () => {
    const deps = setUp();
    const late = held();
    deps.register.mockImplementationOnce(() => late.promise);
    const app = await appWith(deps);
    app.change(personA);
    const signingUp = app.pushSignUp.signUp();
    await vi.waitFor(() => expect(deps.register).toHaveBeenCalledTimes(1));

    app.change(null);
    app.change(personB);
    late.open();
    await signingUp;
    await app.pushSignUp.signUp();
    await app.pushSignUp.signUp();

    expect(deps.register).toHaveBeenCalledTimes(2);
  });

  it("Given the sign out itself failed and the person stays signed in, when sign-up runs again, then the token is saved again", async () => {
    const deps = setUp();
    const app = await appWith(deps, async () => {
      throw new Error("no network");
    });
    app.change(personA);
    await app.pushSignUp.signUp();

    await expect(app.signOut()).rejects.toThrow("no network");
    await app.pushSignUp.signUp();

    expect(deps.remove).toHaveBeenCalledTimes(1);
    expect(deps.register).toHaveBeenCalledTimes(2);
  });
});

// Spec: agent-os/specs/2026-12-23-0009-push-follow-ups (B388)
const stops = (device: FakePushDevice) =>
  device.calls.filter((call) => call === "stopDelivery").length;

/** token() answers only when the test opens it; later reads answer at once. */
function holdFirstRead(device: FakePushDevice, seen: string[] = []) {
  const gate = held();
  const read = vi.spyOn(device, "token").mockImplementationOnce(async () => {
    await gate.promise;
    seen.push("read ended");
    return fakeToken;
  });
  return { read, open: gate.open };
}

describe("Read the token again", () => {
  it("Given the token is not known and the first read at sign out fails, when the person signs out, then it is read once more at once and the token is removed", async () => {
    const { createPushSignUp } = await load();
    vi.spyOn(console, "warn").mockImplementation(never);
    vi.useFakeTimers();
    const deps = setUp();
    const read = vi.spyOn(deps.device, "token").mockRejectedValueOnce(new Error("not ready"));

    // The fake clock never moves: the second read has no pause before it.
    await createPushSignUp(deps).beforeSignOut();

    expect(read).toHaveBeenCalledTimes(2);
    expect(deps.remove.mock.calls).toEqual([[fakeToken]]);
  });

  it("Given a sign-up still reading the token, when the person signs out and that read fails, then it is read once more and the token is removed", async () => {
    const { createPushSignUp } = await load();
    vi.spyOn(console, "warn").mockImplementation(never);
    const deps = setUp();
    const gate = held();
    const read = vi.spyOn(deps.device, "token").mockImplementationOnce(async () => {
      await gate.promise;
      throw new Error("not ready");
    });
    const pushSignUp = createPushSignUp(deps);
    const signingUp = pushSignUp.signUp();
    await vi.waitFor(() => expect(read).toHaveBeenCalled());

    const signingOut = pushSignUp.beforeSignOut();
    gate.open();
    await Promise.all([signingUp, signingOut]);

    expect(read).toHaveBeenCalledTimes(2);
    expect(deps.remove.mock.calls).toEqual([[fakeToken]]);
    expect(deps.register).not.toHaveBeenCalled();
  });

  it("Given both reads at sign out fail, when the person signs out, then there is no third read, no remove is sent, and the sign out does not wait", async () => {
    const { createPushSignUp } = await load();
    vi.spyOn(console, "warn").mockImplementation(never);
    vi.useFakeTimers();
    const deps = setUp(fakePushDevice({ give: new Error("no Firebase project") }));

    // The fake clock never moves: this ends only if nothing waits for the cap.
    await createPushSignUp(deps).beforeSignOut();

    expect(deps.device.tokenReads).toBe(2);
    expect(deps.remove).not.toHaveBeenCalled();
  });

  it("Given the first read at sign out fails only after the 3 s are over, when the sign out has gone on, then the token is not read again and no remove is sent", async () => {
    const { createPushSignUp } = await load();
    vi.spyOn(console, "warn").mockImplementation(never);
    vi.useFakeTimers();
    const deps = setUp();
    const read = vi
      .spyOn(deps.device, "token")
      .mockImplementationOnce(
        () => new Promise((_, reject) => setTimeout(() => reject(new Error("late")), 5000)),
      );
    const ended = vi.fn();
    void createPushSignUp(deps).beforeSignOut().then(ended);
    await vi.advanceTimersByTimeAsync(3000);
    expect(ended).toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(2000);

    expect(read).toHaveBeenCalledTimes(1);
    expect(deps.remove).not.toHaveBeenCalled();
    expect(stops(deps.device)).toBe(1);
  });
});

describe("Stop delivery on the phone", () => {
  it("Given a saved token, when the person signs out, then the token is removed and delivery is stopped on the phone before the session ends", async () => {
    const { createPushSignUp } = await load();
    const seen: string[] = [];
    const deps = setUp();
    deps.remove.mockImplementation(async (token) => {
      seen.push(`removed ${token}`);
    });
    vi.spyOn(deps.device, "stopDelivery").mockImplementation(async () => {
      seen.push("stopped");
    });
    const pushSignUp = createPushSignUp(deps);
    await pushSignUp.signUp();

    await pushSignUp.beforeSignOut();
    seen.push("session ended");

    expect(seen.slice(0, -1).sort()).toEqual([`removed ${fakeToken}`, "stopped"]);
    expect(seen.at(-1)).toBe("session ended");
  });

  it("Given both reads fail, the remove fails or finds no network, or the permission is off, when the person signs out, then delivery is still stopped on the phone", async () => {
    const { createPushSignUp } = await load();
    vi.spyOn(console, "warn").mockImplementation(never);
    const noRead = setUp(fakePushDevice({ give: new Error("no Firebase project") }));
    const failed = setUp();
    failed.remove.mockRejectedValue(new Error("server_error"));
    const offline = setUp();
    offline.remove.mockRejectedValue(new TypeError("Network request failed"));
    const off = setUp(fakePushDevice({ permission: "denied" }));

    for (const deps of [noRead, failed, offline, off]) {
      const pushSignUp = createPushSignUp(deps);
      await pushSignUp.signUp();

      await pushSignUp.beforeSignOut();
    }

    expect([noRead, failed, offline, off].map((deps) => stops(deps.device))).toEqual([1, 1, 1, 1]);
  });

  it("Given a token read on its way, when the person signs out, then delivery is stopped only after that read ended", async () => {
    const { createPushSignUp } = await load();
    const seen: string[] = [];
    const deps = setUp();
    const token = holdFirstRead(deps.device, seen);
    vi.spyOn(deps.device, "stopDelivery").mockImplementation(async () => {
      seen.push("stopped");
    });
    const pushSignUp = createPushSignUp(deps);
    const signingUp = pushSignUp.signUp();
    await vi.waitFor(() => expect(token.read).toHaveBeenCalled());

    const signingOut = pushSignUp.beforeSignOut();
    token.open();
    await Promise.all([signingUp, signingOut]);

    expect(seen).toEqual(["read ended", "stopped"]);
  });

  it("Given a save or a remove that is stuck, when the person signs out, then delivery is stopped without waiting for it", async () => {
    const { createPushSignUp } = await load();
    vi.spyOn(console, "warn").mockImplementation(never);
    vi.useFakeTimers();
    const stuckSave = setUp();
    stuckSave.register.mockImplementation(() => new Promise<void>(never));
    const stuckRemove = setUp();
    stuckRemove.remove.mockImplementation(() => new Promise<void>(never));

    for (const deps of [stuckSave, stuckRemove]) {
      const pushSignUp = createPushSignUp(deps);
      void pushSignUp.signUp();
      await vi.advanceTimersByTimeAsync(0);

      void pushSignUp.beforeSignOut();
      await vi.advanceTimersByTimeAsync(0);

      expect(stops(deps.device)).toBe(1);
    }
  });

  it("Given stopping delivery fails or never ends, when the person signs out, then the remove is still sent, they are signed out within 3 s, and only the error's name is logged", async () => {
    const { createPushSignUp } = await load();
    const warn = vi.spyOn(console, "warn").mockImplementation(never);
    vi.useFakeTimers();
    const fails = setUp(
      fakePushDevice({ stopFail: new TypeError(`no Firebase for ${fakeToken}`) }),
    );
    const stuck = setUp();
    vi.spyOn(stuck.device, "stopDelivery").mockImplementation(() => new Promise<void>(never));

    for (const [deps, name] of [
      [fails, "TypeError"],
      [stuck, "TimeoutError"],
    ] as const) {
      warn.mockClear();
      const pushSignUp = createPushSignUp(deps);
      await pushSignUp.signUp();
      const ended = vi.fn();

      void pushSignUp.beforeSignOut().then(ended);
      await vi.advanceTimersByTimeAsync(3000);

      expect(ended).toHaveBeenCalled();
      expect(deps.remove.mock.calls).toEqual([[fakeToken]]);
      expect(warn.mock.calls).toEqual([[expect.any(String), name]]);
    }
  });

  it("Given a token read that ends after the 3 s, when nobody signed in since, then delivery is stopped then", async () => {
    const { createPushSignUp } = await load();
    vi.spyOn(console, "warn").mockImplementation(never);
    vi.useFakeTimers();
    const deps = setUp();
    const token = holdFirstRead(deps.device);
    const pushSignUp = createPushSignUp(deps);
    void pushSignUp.beforeSignOut();
    await vi.advanceTimersByTimeAsync(3000);
    pushSignUp.endRun();
    expect(stops(deps.device)).toBe(0);

    token.open();
    await vi.advanceTimersByTimeAsync(0);

    expect(stops(deps.device)).toBe(1);
  });

  it("Given a token read that ends after the 3 s, when the next person's sign-up already started, then delivery is not stopped", async () => {
    const { createPushSignUp } = await load();
    vi.spyOn(console, "warn").mockImplementation(never);
    vi.useFakeTimers();
    // The same late read twice: only the phone nobody signed in on again is stopped.
    const nobody = setUp();
    const next = setUp();

    for (const deps of [nobody, next]) {
      const token = holdFirstRead(deps.device);
      const pushSignUp = createPushSignUp(deps);
      void pushSignUp.beforeSignOut();
      await vi.advanceTimersByTimeAsync(3000);
      pushSignUp.endRun();
      if (deps === next) void pushSignUp.signUp();
      await vi.advanceTimersByTimeAsync(0);

      token.open();
      await vi.advanceTimersByTimeAsync(0);
    }

    expect(stops(nobody.device)).toBe(1);
    expect(stops(next.device)).toBe(0);
    expect(next.register.mock.calls).toEqual([[fakeToken]]);
  });

  it("Given a saved token and a token read on its way (app back to the front), when the person signs out, then the token is removed at once and delivery is stopped only after that read ended", async () => {
    const { createPushSignUp } = await load();
    const deps = setUp();
    const pushSignUp = createPushSignUp(deps);
    await pushSignUp.signUp();
    const token = holdFirstRead(deps.device);
    const signingUp = pushSignUp.signUp();
    await vi.waitFor(() => expect(token.read).toHaveBeenCalled());

    const signingOut = pushSignUp.beforeSignOut();
    await vi.waitFor(() => expect(deps.remove.mock.calls).toEqual([[fakeToken]]));
    expect(stops(deps.device)).toBe(0);
    token.open();
    await Promise.all([signingUp, signingOut]);

    expect(stops(deps.device)).toBe(1);
  });

  it("Given a token read that outlives its 10 s cap, when it ends after the stop and no signed-in person needs delivery, then delivery is stopped again; when the next person's sign-up already started, it is not", async () => {
    const { createPushSignUp } = await load();
    vi.spyOn(console, "warn").mockImplementation(never);
    vi.useFakeTimers();
    const nobody = setUp();
    const next = setUp();

    for (const deps of [nobody, next]) {
      const token = holdFirstRead(deps.device);
      const pushSignUp = createPushSignUp(deps);
      void pushSignUp.beforeSignOut();
      await vi.advanceTimersByTimeAsync(3000);
      pushSignUp.endRun();
      await vi.advanceTimersByTimeAsync(7000);
      expect(stops(deps.device)).toBe(1);
      if (deps === next) await pushSignUp.signUp();

      token.open();
      await vi.advanceTimersByTimeAsync(0);
    }

    expect(stops(nobody.device)).toBe(2);
    expect(stops(next.device)).toBe(1);
    expect(next.register.mock.calls).toEqual([[fakeToken]]);
  });

  it("Given a stop still on its way, when the next person logs in, then their token is read only after the stop ended, or after 10 s, and saved", async () => {
    const { createPushSignUp } = await load();
    vi.spyOn(console, "warn").mockImplementation(never);
    vi.useFakeTimers();
    const slow = setUp();
    const stop = held();
    vi.spyOn(slow.device, "stopDelivery").mockImplementation(() => stop.promise);
    const stuck = setUp();
    vi.spyOn(stuck.device, "stopDelivery").mockImplementation(() => new Promise<void>(never));

    for (const deps of [slow, stuck]) {
      const pushSignUp = createPushSignUp(deps);
      void pushSignUp.beforeSignOut();
      await vi.advanceTimersByTimeAsync(3000);
      pushSignUp.endRun();

      void pushSignUp.signUp();
      await vi.advanceTimersByTimeAsync(5000);
      expect(deps.device.tokenReads).toBe(1);
      expect(deps.register).not.toHaveBeenCalled();
      if (deps === slow) stop.open();
      await vi.advanceTimersByTimeAsync(deps === slow ? 0 : 5000);

      expect(deps.device.tokenReads).toBe(2);
      expect(deps.register.mock.calls).toEqual([[fakeToken]]);
    }
  });

  it("Given a simulator or an app built before `expo-notifications`, when the person signs out, then nothing is stopped and the sign out does not wait", async () => {
    const { createPushSignUp } = await load();
    const { unavailablePushDevice } = await loadPort();
    const oldBuild = vi.spyOn(unavailablePushDevice, "stopDelivery");
    vi.useFakeTimers();
    const simulator = fakePushDevice({ realPhone: false });
    const realPhone = fakePushDevice();

    // The fake clock never moves: this ends only if nothing waits for the cap.
    for (const device of [simulator, unavailablePushDevice, realPhone]) {
      await createPushSignUp({ ...setUp(), device }).beforeSignOut();
    }

    expect(oldBuild).not.toHaveBeenCalled();
    expect(stops(simulator)).toBe(0);
    expect(stops(realPhone)).toBe(1);
  });
});

// Spec: agent-os/specs/2026-12-23-0036-push-stops-with-session (B495)
describe("The session ends by itself", () => {
  it("Given a saved token, when a 401 or the auth client ends the session, then delivery is stopped on the phone once and no remove is sent", async () => {
    vi.useFakeTimers();
    const refused = setUp();
    const ended = setUp();

    for (const deps of [refused, ended]) {
      const app = await appWith(deps);
      app.change(personA);
      await app.pushSignUp.signUp();

      if (deps === refused) await app.session.signOutIfToken(personA.accessToken);
      else app.change(null);
      await vi.advanceTimersByTimeAsync(10_000);
    }

    expect([refused, ended].map((deps) => stops(deps.device))).toEqual([1, 1]);
    expect(refused.remove).not.toHaveBeenCalled();
    expect(ended.remove).not.toHaveBeenCalled();
  });

  it("Given no token was read in this run or the permission is off, when the session ends by itself, then delivery is still stopped", async () => {
    vi.useFakeTimers();
    const neverRan = setUp();
    const off = setUp(fakePushDevice({ permission: "denied" }));

    for (const deps of [neverRan, off]) {
      const app = await appWith(deps);
      app.change(personA);
      if (deps === off) await app.pushSignUp.signUp();

      app.change(null);
      await vi.advanceTimersByTimeAsync(0);
    }

    expect([neverRan, off].map((deps) => stops(deps.device))).toEqual([1, 1]);
    expect([neverRan, off].map((deps) => deps.device.tokenReads)).toEqual([0, 0]);
  });

  it("Given a token read on its way, when the session ends by itself, then delivery is stopped only after that read ended and nothing is saved; when the next person's sign-up already started, it is not stopped", async () => {
    vi.useFakeTimers();
    const nobody = setUp();
    const next = setUp();

    for (const deps of [nobody, next]) {
      const token = holdFirstRead(deps.device);
      const app = await appWith(deps);
      app.change(personA);
      void app.pushSignUp.signUp();
      await vi.advanceTimersByTimeAsync(0);
      expect(token.read).toHaveBeenCalledTimes(1);

      app.change(null);
      if (deps === next) {
        app.change(personB);
        void app.pushSignUp.signUp();
      }
      await vi.advanceTimersByTimeAsync(0);
      expect(stops(deps.device)).toBe(0);
      token.open();
      await vi.advanceTimersByTimeAsync(0);
    }

    expect(stops(nobody.device)).toBe(1);
    expect(nobody.register).not.toHaveBeenCalled();
    expect(stops(next.device)).toBe(0);
    // Only the next person's own save.
    expect(next.register.mock.calls).toEqual([[fakeToken]]);
  });

  it("Given a stop on its way after a 401, when the next person logs in, then their token is read only after the stop ended, and saved", async () => {
    vi.useFakeTimers();
    const deps = setUp();
    const gate = held();
    const stop = vi.spyOn(deps.device, "stopDelivery").mockImplementation(() => gate.promise);
    const app = await appWith(deps);
    app.change(personA);
    await app.pushSignUp.signUp();
    await app.session.signOutIfToken(personA.accessToken);
    await vi.advanceTimersByTimeAsync(0);
    expect(stop).toHaveBeenCalledTimes(1);

    app.change(personB);
    void app.pushSignUp.signUp();
    await vi.advanceTimersByTimeAsync(5000);
    expect(deps.device.tokenReads).toBe(1);
    gate.open();
    await vi.advanceTimersByTimeAsync(0);

    expect(deps.device.tokenReads).toBe(2);
    expect(deps.register.mock.calls).toEqual([[fakeToken], [fakeToken]]);
  });

  it("Given stopping delivery fails after a 401, when the next person logs in, then their token is saved and only the error's name is logged", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(never);
    vi.useFakeTimers();
    const deps = setUp(fakePushDevice({ stopFail: new TypeError(`no Firebase for ${fakeToken}`) }));
    const app = await appWith(deps);
    app.change(personA);
    await app.pushSignUp.signUp();
    await app.session.signOutIfToken(personA.accessToken);
    await vi.advanceTimersByTimeAsync(0);

    app.change(personB);
    await app.pushSignUp.signUp();

    expect(deps.register.mock.calls).toEqual([[fakeToken], [fakeToken]]);
    expect(warn.mock.calls).toEqual([[expect.any(String), "TypeError"]]);
    expect(JSON.stringify(warn.mock.calls)).not.toContain(fakeToken);
  });

  it("Given a refreshed session of the same person, when it arrives, then delivery is not stopped", async () => {
    vi.useFakeTimers();
    const deps = setUp();
    const app = await appWith(deps);
    app.change(personA);
    await app.pushSignUp.signUp();

    app.change({ ...personA, accessToken: "a2" });
    await vi.advanceTimersByTimeAsync(0);
    const afterRefresh = stops(deps.device);
    // The same phone does stop once that session ends.
    app.change(null);
    await vi.advanceTimersByTimeAsync(0);

    expect([afterRefresh, stops(deps.device)]).toEqual([0, 1]);
  });

  it("Given a normal sign out, when the session ends after its before step, then delivery is not stopped a second time", async () => {
    vi.useFakeTimers();
    // The same end of the session, with and without the before step: one stop each.
    const signsOut = setUp();
    const endsByItself = setUp();

    for (const deps of [signsOut, endsByItself]) {
      const app = await appWith(deps);
      app.change(personA);
      await app.pushSignUp.signUp();

      if (deps === signsOut) await app.signOut();
      else await app.session.signOut();
      await vi.advanceTimersByTimeAsync(0);
      expect(app.session.state().status).toBe("signed_out");
    }

    expect([signsOut, endsByItself].map((deps) => stops(deps.device))).toEqual([1, 1]);
    expect(signsOut.remove.mock.calls).toEqual([[fakeToken]]);
  });

  it("Given a simulator or an app built before `expo-notifications`, when the session ends by itself, then nothing is stopped", async () => {
    const { unavailablePushDevice } = await loadPort();
    const oldBuild = vi.spyOn(unavailablePushDevice, "stopDelivery");
    vi.useFakeTimers();
    const simulator = fakePushDevice({ realPhone: false });
    const realPhone = fakePushDevice();

    for (const device of [simulator, unavailablePushDevice, realPhone]) {
      const app = await appWith({ ...setUp(), device });
      app.change(personA);
      await app.pushSignUp.signUp();

      app.change(null);
      await vi.advanceTimersByTimeAsync(0);
    }

    expect(oldBuild).not.toHaveBeenCalled();
    expect(stops(simulator)).toBe(0);
    expect(stops(realPhone)).toBe(1);
  });
});

// Spec: agent-os/specs/2026-12-23-2110-push-stops-dead-session (B512). What auth-js keeps saved
// (refused, no network, 5xx) is tested in auth/auth-only-client.test.ts.
describe("Nobody is signed in at app open", () => {
  /** The app opens and nobody is signed in; `saved` is what the phone still has saved. */
  async function openApp(deps: PushSignUpDeps, saved: boolean | Error) {
    const phone = { saved };
    const hasSavedSession = vi.fn(async () => {
      if (phone.saved instanceof Error) throw phone.saved;
      return phone.saved;
    });
    const app = await appWith(deps, undefined, hasSavedSession);
    await vi.advanceTimersByTimeAsync(0);
    return { ...app, phone, hasSavedSession };
  }
  const settle = () => vi.advanceTimersByTimeAsync(0);

  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("Given a saved session whose refresh Supabase refuses, when the app opens, then delivery is stopped once, however often the session store says signed out", async () => {
    const deps = setUp();
    const app = await openApp(deps, false);

    app.change(null);
    app.change(null);
    await settle();

    expect(stops(deps.device)).toBe(1);
  });

  it("Given a saved session and no network or a 5xx, when the app opens, then delivery is not stopped; when a later refresh is refused, it is stopped then; when it works, it is not", async () => {
    const refused = setUp();
    const works = setUp();
    const refusedApp = await openApp(refused, true);
    const worksApp = await openApp(works, true);
    const atOpen = [stops(refused.device), stops(works.device)];

    refusedApp.phone.saved = false;
    refusedApp.change(null);
    worksApp.change(personA);
    await settle();

    expect(refusedApp.hasSavedSession).toHaveBeenCalledTimes(2);
    expect(worksApp.hasSavedSession).toHaveBeenCalledTimes(1);
    expect(atOpen).toEqual([0, 0]);
    expect([stops(refused.device), stops(works.device)]).toEqual([1, 0]);
  });

  it("Given no saved session (never logged in, or an earlier stop failed), when the app opens, then delivery is stopped once, the permission is never asked and no token is read", async () => {
    vi.spyOn(console, "warn").mockImplementation(never);
    const neverLoggedIn = setUp(fakePushDevice({ permission: "undetermined" }));
    const stopFailed = setUp(fakePushDevice({ stopFail: new Error("no Firebase") }));

    await openApp(neverLoggedIn, false);
    await openApp(stopFailed, false);
    const firstOpen = stops(stopFailed.device);
    stopFailed.device.stopFail = null;
    await openApp(stopFailed, false);

    expect(stops(neverLoggedIn.device)).toBe(1);
    expect([firstOpen, stops(stopFailed.device)]).toEqual([1, 2]);
    for (const { device, register } of [neverLoggedIn, stopFailed]) {
      expect([device.asked, device.tokenReads]).toEqual([0, 0]);
      expect(register).not.toHaveBeenCalled();
    }
  });

  it("Given reading the saved session fails, when the app opens, then delivery is not stopped and only the error's name is logged", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(never);
    const deps = setUp();

    await openApp(deps, new TypeError("keychain has refresh-secret"));

    expect(warn.mock.calls).toEqual([[expect.any(String), "TypeError"]]);
    expect(JSON.stringify(warn.mock.calls)).not.toContain("refresh-secret");
    expect(stops(deps.device)).toBe(0);
  });

  it("Given a person signed in during this app run, when they leave, then only the B495 and B388 steps stop delivery, never this one as well", async () => {
    const signsOut = setUp();
    const endsByItself = setUp();

    for (const deps of [signsOut, endsByItself]) {
      const app = await openApp(deps, true);
      app.change(personA);
      await app.pushSignUp.signUp();
      app.phone.saved = false;

      if (deps === signsOut) await app.signOut();
      app.change(null);
      app.change(null);
      await settle();

      // Asked at app open only, never after the log in.
      expect(app.hasSavedSession).toHaveBeenCalledTimes(1);
    }

    expect([signsOut, endsByItself].map((deps) => stops(deps.device))).toEqual([1, 1]);
  });

  it("Given a stop at app open on its way or failing, when a person logs in, then their token is read only after it ended, and saved", async () => {
    vi.spyOn(console, "warn").mockImplementation(never);
    const onItsWay = setUp();
    const fails = setUp();

    for (const deps of [onItsWay, fails]) {
      const gate = held();
      const stop = vi.spyOn(deps.device, "stopDelivery").mockImplementation(async () => {
        await gate.promise;
        if (deps === fails) throw new Error("no Firebase");
      });
      const app = await openApp(deps, false);
      expect(stop).toHaveBeenCalledTimes(1);

      app.change(personA);
      void app.pushSignUp.signUp();
      await vi.advanceTimersByTimeAsync(5000);
      expect(deps.device.tokenReads).toBe(0);
      gate.open();
      await settle();

      expect(deps.register.mock.calls).toEqual([[fakeToken]]);
      expect(stop).toHaveBeenCalledTimes(1);
    }
  });

  it("Given the saved session is still being read, when a person logs in, then delivery is not stopped", async () => {
    const deps = setUp();
    const gate = held();
    const hasSavedSession = vi.fn(async () => {
      await gate.promise;
      return false;
    });
    const app = await appWith(deps, undefined, hasSavedSession);

    app.change(personA);
    gate.open();
    await settle();

    expect(hasSavedSession).toHaveBeenCalledTimes(1);
    expect(stops(deps.device)).toBe(0);
  });

  it("Given a simulator or an app built before `expo-notifications`, when the app opens with nobody signed in, then nothing is stopped", async () => {
    const { unavailablePushDevice } = await loadPort();
    const oldBuild = vi.spyOn(unavailablePushDevice, "stopDelivery");
    const simulator = fakePushDevice({ realPhone: false });
    const realPhone = fakePushDevice();

    for (const device of [simulator, unavailablePushDevice, realPhone]) {
      await openApp({ ...setUp(), device }, false);
    }

    expect(oldBuild).not.toHaveBeenCalled();
    expect(stops(simulator)).toBe(0);
    expect(stops(realPhone)).toBe(1);
  });

  it("Given the app, when it opens, then the check runs for the whole app run on auth's own saved session", () => {
    // The hook has no unit test (React Native). The root layout loads it through the feature's door.
    const hook = readSource("features/notifications/hooks/use-push-sign-up.ts");

    expect(hook).toMatch(/followSignedInRun\(pushSignUp, \{[^}]*\bhasSavedSession\b/);
    expect(hook).toMatch(/import \{[^}]*\bhasSavedSession\b[^}]*\} from "\.\.\/\.\.\/auth"/);
    expect(readSource("app/_layout.tsx")).toContain('from "../features/notifications"');
  });
});

describe("A yes after the session ended", () => {
  it("Given the permission dialog is open, when the session ends and the person then says yes, then no token is read, nothing is saved and delivery stays stopped", async () => {
    vi.useFakeTimers();
    const deps = setUp(fakePushDevice({ permission: "undetermined" }));
    const dialog = held();
    vi.spyOn(deps.device, "ask").mockImplementation(async () => {
      await dialog.promise;
      deps.device.permission = "granted";
      return "granted";
    });
    const app = await appWith(deps);
    app.change(personA);
    await app.pushSignUp.signUp();
    const answering = explainerAnswer("turn_on", deps.device, app.pushSignUp.signUp);

    app.change(null);
    await vi.advanceTimersByTimeAsync(0);
    dialog.open();
    await answering;
    await vi.advanceTimersByTimeAsync(0);

    expect(deps.device.tokenReads).toBe(0);
    expect(deps.register).not.toHaveBeenCalled();
    expect(stops(deps.device)).toBe(1);
  });

  it("Given a token read that outlives its 10 s cap, when the session ends, a yes comes and then that read ends, then delivery is stopped again", async () => {
    vi.spyOn(console, "warn").mockImplementation(never);
    vi.useFakeTimers();
    const deps = setUp();
    const token = holdFirstRead(deps.device);
    const app = await appWith(deps);
    app.change(personA);
    void app.pushSignUp.signUp();
    await vi.advanceTimersByTimeAsync(10_000);

    app.change(null);
    await vi.advanceTimersByTimeAsync(0);
    expect(stops(deps.device)).toBe(1);
    await app.pushSignUp.signUp();
    token.open();
    await vi.advanceTimersByTimeAsync(0);

    expect(stops(deps.device)).toBe(2);
  });

  it("Given a yes after the session ended, when a person logs in, then their token is saved once", async () => {
    vi.useFakeTimers();
    const deps = setUp(fakePushDevice({ permission: "undetermined" }));
    const app = await appWith(deps);
    const savedFor: (string | null)[] = [];
    deps.register.mockImplementation(async () => {
      const state = app.session.state();
      savedFor.push(state.status === "signed_in" ? state.session.userId : null);
    });
    app.change(personA);
    await app.pushSignUp.signUp();
    app.change(null);
    await vi.advanceTimersByTimeAsync(0);
    await explainerAnswer("turn_on", deps.device, app.pushSignUp.signUp);
    await vi.advanceTimersByTimeAsync(0);

    app.change(personB);
    await app.pushSignUp.signUp();

    expect(savedFor).toEqual([personB.userId]);
  });
});

describe("Channels never block the sign-up", () => {
  it("Given a `setChannel` that never ends, when 10 s have passed, then the buttons are set, the token can be saved and only the error's name is logged", async () => {
    const { createPushSignUp } = await load();
    const warn = vi.spyOn(console, "warn").mockImplementation(never);
    vi.useFakeTimers();
    const deps = setUp();
    vi.spyOn(deps.device, "setChannel").mockImplementationOnce(() => new Promise<void>(never));
    const pushSignUp = createPushSignUp(deps);
    // As the hook does: the sign-up starts once the channels are done.
    void pushSignUp.channels().then(() => pushSignUp.signUp());

    await vi.advanceTimersByTimeAsync(10_000);

    expect(deps.device.buttons).toHaveLength(1);
    expect(deps.register.mock.calls).toEqual([[fakeToken]]);
    expect(warn.mock.calls).toEqual([[expect.any(String), "TimeoutError"]]);
  });

  it("Given a `setButtons` that never ends, when 10 s have passed, then the token can be saved and only the error's name is logged", async () => {
    const { createPushSignUp } = await load();
    const warn = vi.spyOn(console, "warn").mockImplementation(never);
    vi.useFakeTimers();
    const deps = setUp();
    vi.spyOn(deps.device, "setButtons").mockImplementationOnce(() => new Promise<void>(never));
    const pushSignUp = createPushSignUp(deps);
    void pushSignUp.channels().then(() => pushSignUp.signUp());

    await vi.advanceTimersByTimeAsync(10_000);

    expect(deps.register.mock.calls).toEqual([[fakeToken]]);
    expect(warn.mock.calls).toEqual([[expect.any(String), "TimeoutError"]]);
  });

  it("Given channels that are stuck, when the person signs out or the session ends before the 10 s cap, then no token is read and nothing is saved after it", async () => {
    const { createPushSignUp } = await load();
    vi.spyOn(console, "warn").mockImplementation(never);
    vi.useFakeTimers();
    const signsOut = setUp();
    const sessionEnds = setUp();
    const stays = setUp();

    for (const deps of [signsOut, sessionEnds, stays]) {
      vi.spyOn(deps.device, "setChannel").mockImplementationOnce(() => new Promise<void>(never));
      const pushSignUp = createPushSignUp(deps);
      void pushSignUp.start();
      await vi.advanceTimersByTimeAsync(1000);
      if (deps === signsOut) await pushSignUp.beforeSignOut();
      if (deps !== stays) pushSignUp.endRun();
      deps.device.calls.length = 0;

      await vi.advanceTimersByTimeAsync(9000);
    }

    expect(signsOut.device.calls).not.toContain("token");
    expect(sessionEnds.device.calls).not.toContain("token");
    expect(signsOut.register).not.toHaveBeenCalled();
    expect(sessionEnds.register).not.toHaveBeenCalled();
    expect(stays.register.mock.calls).toEqual([[fakeToken]]);
    // The hook has no unit test (React Native): it must use start(), not channels() then signUp().
    const hook = readSource("features/notifications/hooks/use-push-sign-up.ts");
    expect(hook).toContain("pushSignUp.start()");
    expect(hook).not.toContain("pushSignUp.channels()");
  });
});

describe("Permissions", () => {
  it("Given signed out, when the app starts, then no token is read and nothing is saved (the tabs, which run sign-up, exist only signed in)", async () => {
    const { createPushSignUp } = await load();
    const deps = setUp();

    // App start signed out: sign-up is built but never run (no tabs).
    await createPushSignUp(deps).channels();

    expect(deps.device.tokenReads).toBe(0);
    expect(deps.register).not.toHaveBeenCalled();
    expect(readSource("app/(tabs)/_layout.tsx")).toContain("usePushSignUp(");
    expect(readSource("app/_layout.tsx")).not.toContain("usePushSignUp(");
    expect(readSource("app/(auth)/_layout.tsx")).not.toContain("usePushSignUp(");
  });

  it("Given an owner, a tech, or a person in business A and B, when sign-up runs, then it is the same single save with no business id (the token is the person's, B73)", async () => {
    const { createPushSignUp } = await load();
    const calls: unknown[][] = [];
    for (const _person of ["owner", "tech", "in business A and B"]) {
      const deps = setUp();

      await createPushSignUp(deps).signUp();

      calls.push(deps.register.mock.calls);
    }

    expect(calls).toEqual([[[fakeToken]], [[fakeToken]], [[fakeToken]]]);
    expect(Object.keys(registerPushToken.body.shape)).toEqual(["token"]);
  });

  it('Given sign-up, when it runs, then it only reads the permission: only the explainer\'s "Turn on notifications" asks the phone (F17: explain first)', async () => {
    const { createPushSignUp } = await load();
    const statuses = ["granted", "denied", "undetermined", "unavailable"] as const;
    const devices = statuses.map((permission) => fakePushDevice({ permission }));

    for (const device of devices) {
      const pushSignUp = createPushSignUp(setUp(device));
      await pushSignUp.channels();
      await pushSignUp.signUp();
      await pushSignUp.beforeSignOut();
    }

    expect(devices.map((device) => device.asked)).toEqual([0, 0, 0, 0]);
    expect(devices.every((device) => device.calls.includes("status"))).toBe(true);
  });

  it("Given an owner or a tech, in business A or B, when they sign out, then the same steps run with no role and no business id (the token is the person's, B73)", async () => {
    const { createPushSignUp } = await load();
    const runs: { calls: string[]; removed: unknown[][] }[] = [];
    for (const _person of ["owner in A", "tech in B", "in business A and B"]) {
      const deps = setUp();
      const pushSignUp = createPushSignUp(deps);
      await pushSignUp.signUp();

      await pushSignUp.beforeSignOut();

      runs.push({ calls: deps.device.calls, removed: deps.remove.mock.calls });
    }

    expect(runs[0]?.calls).toContain("stopDelivery");
    expect(runs[0]?.removed).toEqual([[fakeToken]]);
    expect(runs).toEqual([runs[0], runs[0], runs[0]]);
    expect(Object.keys(removePushToken.body.shape)).toEqual(["token"]);
  });

  it("Given a sign out, when delivery is stopped, then the phone is never asked for the permission", async () => {
    const { createPushSignUp } = await load();
    const statuses = ["granted", "denied", "undetermined", "unavailable"] as const;
    const devices = statuses.map((permission) => fakePushDevice({ permission }));

    for (const device of devices) {
      await createPushSignUp(setUp(device)).beforeSignOut();
    }

    expect(devices.map(stops)).toEqual([1, 1, 1, 1]);
    expect(devices.map((device) => device.asked)).toEqual([0, 0, 0, 0]);
  });

  it("Given an owner or a tech, in business A or B, when their session ends by itself, then the same steps run with no role and no business id, and the phone is never asked for the permission", async () => {
    vi.useFakeTimers();
    const runs: { calls: string[]; stoppedWith: unknown[][]; asked: number }[] = [];
    for (const userId of ["owner-in-a", "tech-in-a", "owner-in-b", "tech-in-b"]) {
      const deps = setUp();
      const stop = vi.spyOn(deps.device, "stopDelivery");
      const app = await appWith(deps);
      app.change({ ...personA, userId });
      await app.pushSignUp.signUp();

      app.change(null);
      await vi.advanceTimersByTimeAsync(0);

      const { calls, asked } = deps.device;
      runs.push({ calls, stoppedWith: stop.mock.calls, asked });
    }

    expect(runs[0]?.stoppedWith).toEqual([[]]);
    expect(runs[0]?.asked).toBe(0);
    expect(runs).toEqual([runs[0], runs[0], runs[0], runs[0]]);
  });
});

// The app has no @types/node (React Native types only), so type just the fs call we use.
function readSource(path: string): string {
  const fs = (
    globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
  ).process.getBuiltinModule("node:fs") as { readFileSync(path: URL, encoding: "utf8"): string };
  return fs.readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
}
