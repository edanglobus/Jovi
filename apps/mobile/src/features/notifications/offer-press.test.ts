// Spec: agent-os/specs/2026-12-22-1130-offer-push-buttons (B361): which button presses count, and
// when one may be sent. Plain TS with the fake PushDevice; `open` stands in for the root layout's
// hook, which opens the offer and hands the answer to tech-job. An `answer` of null: only open it.
import { type AuthSession, createSessionStore, unconfiguredAuthClient } from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type FakePushDevice, fakePushDevice } from "./fake-push-device";
import type { PushResponse } from "./push-device";

// Loaded per test, so each test fails on its own while the module is missing.
const load = () => import("./offer-press");
const loadPort = () => import("./push-device");

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const NOTIFICATION = "0193b6a0-7c00-7000-8000-0000000000d1";
const SECOND_NOTIFICATION = "0193b6a0-7c00-7000-8000-0000000000d2";
const ann: AuthSession = {
  accessToken: "ann-token-1",
  userId: "0193b6a0-7c00-7000-8000-0000000000a1",
};
const START = Date.parse("2026-12-22T15:00:00.000Z");
const dan: AuthSession = { accessToken: "d1", userId: "0193b6a0-7c00-7000-8000-0000000000a3" };

const data = {
  notificationId: NOTIFICATION,
  category: "job_offer",
  jobId: JOB,
  businessId: BUSINESS,
  userId: ann.userId,
};
const press = (action: string, changes: Record<string, unknown> = {}): PushResponse => ({
  id: "push-1",
  action,
  data: { ...data, ...changes },
});

const nothing = (): void => undefined;
/** Lets every waiting promise step run, before a "nothing happened" check. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** The app from its start: the session is not known until sessionIs(), the clock is the test's. */
async function startApp({
  device = fakePushDevice(),
  inFront = true,
}: {
  device?: FakePushDevice;
  inFront?: boolean;
} = {}) {
  const { createOfferPresses } = await load();
  let change: (session: AuthSession | null) => void = nothing;
  let saved: AuthSession | null = null;
  const session = createSessionStore({
    ...unconfiguredAuthClient,
    getSession: async () => saved,
    onSessionChange: (listener) => {
      change = listener;
      return nothing;
    },
  });
  const frontListeners = new Set<() => void>();
  let active = inFront;
  let now = START;
  const open = vi.fn();
  const presses = createOfferPresses({
    device,
    session,
    front: {
      isActive: () => active,
      subscribe: (listener: () => void) => {
        frontListeners.add(listener);
        return () => {
          frontListeners.delete(listener);
        };
      },
    },
    now: () => now,
    open,
  });
  presses.start();
  return {
    device,
    open,
    /** The saved session is read (null: signed out). */
    async sessionIs(next: AuthSession | null) {
      saved = next;
      await session.start();
      await settle();
    },
    async sessionTurns(next: AuthSession | null) {
      change(next);
      await settle();
    },
    async comesToFront() {
      active = true;
      for (const listener of [...frontListeners]) listener();
      await settle();
    },
    async press(response: PushResponse) {
      device.press(response);
      await settle();
    },
    wait(ms: number) {
      now += ms;
    },
  };
}

// Every press here comes at START; it may be sent for 30 s, also while it waits for its screen.
const opened = { businessId: BUSINESS, jobId: JOB, sendUntil: START + 30_000 };
const sent = (answer: "accept" | "decline") => [{ ...opened, answer }];
const onlyOpened = [{ ...opened, answer: null }];

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Which presses count", () => {
  it("Given a build without `expo-notifications`, when the app starts, then no buttons are set, no press is read and nothing throws", async () => {
    const { createOfferPresses } = await load();
    const { unavailablePushDevice } = await loadPort();
    const session = createSessionStore({ ...unconfiguredAuthClient, getSession: async () => ann });
    await session.start();
    const open = vi.fn();
    const presses = createOfferPresses({
      device: unavailablePushDevice,
      session,
      front: { isActive: () => true, subscribe: () => nothing },
      now: () => 0,
      open,
    });

    const stop = presses.start();
    await expect(unavailablePushDevice.setButtons("job_offer", [])).resolves.toBeUndefined();
    await settle();

    expect(open).not.toHaveBeenCalled();
    expect(() => stop()).not.toThrow();
  });

  it.each<[string, PushResponse]>([
    ["a normal tap", press("expo.modules.notifications.actions.DEFAULT")],
    ["another category", press("accept", { category: "job_changed" })],
    ["an unknown action", press("call")],
    ["a missing notificationId", press("accept", { notificationId: undefined })],
    ["a missing jobId", press("accept", { jobId: null })],
    ["a missing businessId", press("accept", { businessId: undefined })],
    ["a missing userId", press("decline", { userId: undefined })],
    ["a wrong notificationId", press("accept", { notificationId: 7 })],
    ["a wrong jobId", press("accept", { jobId: "../today" })],
    ["a wrong businessId", press("accept", { businessId: "b-1" })],
    ["a wrong userId", press("accept", { userId: "" })],
    ["no data", { id: "push-1", action: "accept", data: null }],
    ["data that is text", { id: "push-1", action: "accept", data: JSON.stringify(data) }],
  ])(
    "Given a normal tap, another category, an unknown action or `data` with a missing or wrong id, when it arrives, then nothing is sent, nothing opens and it is not cleared (%s)",
    async (_, response) => {
      const app = await startApp({ device: fakePushDevice({ kept: response }) });
      await app.sessionIs(ann);

      await app.press(response);

      expect(app.open).not.toHaveBeenCalled();
      expect(app.device.cleared).toBe(0);
      expect(app.device.dismissed).toEqual([]);
    },
  );
});

// B511. Spec: agent-os/specs/2026-12-23-1150-unknown-notice
describe("A push of a kind the app does not know (B511)", () => {
  it("Given a press on a push of an unknown kind, also with an Accept action, when the app reads it, then no offer opens and nothing is sent (guard)", async () => {
    const app = await startApp();
    await app.sessionIs(ann);

    for (const action of ["expo.modules.notifications.actions.DEFAULT", "accept"]) {
      await app.press(press(action, { category: "brand_new" }));
    }

    expect(app.open).not.toHaveBeenCalled();
    expect(app.device.dismissed).toEqual([]);
  });
});

describe("The app was closed", () => {
  it("Given the app was closed, when a press starts it, then the press is sent once the session is known, and once only when the listener also gets it", async () => {
    const app = await startApp({ device: fakePushDevice({ kept: press("accept") }) });
    await settle();
    expect(app.open).not.toHaveBeenCalled();

    await app.press(press("accept"));
    await app.sessionIs(ann);
    await app.press(press("accept"));

    expect(app.open.mock.calls).toEqual([sent("accept")]);
  });
});

describe("Pressed again", () => {
  it("Given a press was taken for a notification, when the same or the other button arrives for it again, then nothing more is sent", async () => {
    const app = await startApp();
    await app.sessionIs(ann);
    await app.press(press("decline"));

    await app.press(press("decline"));
    await app.press(press("accept"));

    expect(app.open.mock.calls).toEqual([sent("decline")]);
  });

  it("Given a press was taken, when it is handled, then that push is dismissed and the kept response cleared", async () => {
    const app = await startApp({ device: fakePushDevice({ kept: press("accept") }) });

    await app.sessionIs(ann);

    expect(app.device.dismissed).toEqual(["push-1"]);
    expect(app.device.cleared).toBe(1);
    expect(app.device.kept).toBeNull();
  });

  it("Given the owner sends the offer again (a new notification), when the tech presses a button on it, then it is sent", async () => {
    const app = await startApp();
    await app.sessionIs(ann);
    await app.press(press("decline"));

    await app.press({ ...press("accept", { notificationId: SECOND_NOTIFICATION }), id: "push-2" });

    expect(app.open.mock.calls).toEqual([sent("decline"), sent("accept")]);
    expect(app.device.dismissed).toEqual(["push-1", "push-2"]);
  });
});

describe("Who and when", () => {
  it("Given a signed-out phone, when a button is pressed, then nothing is sent, and nothing is sent after a later log in", async () => {
    const app = await startApp();
    await app.sessionIs(null);

    await app.press(press("accept"));
    const afterPress = app.open.mock.calls.length;
    await app.sessionTurns(ann);

    expect(afterPress).toBe(0);
    expect(app.open).not.toHaveBeenCalled();
  });

  it("Given another person is signed in, when a button on the first person's push is pressed, then nothing is sent and the offer screen opens as the signed-in person", async () => {
    const app = await startApp();
    await app.sessionIs(dan);

    await app.press(press("accept"));

    expect(app.open.mock.calls).toEqual([onlyOpened]);
  });

  it("Given a press while the app is not in front, when it arrives, then nothing is sent until the app is in front", async () => {
    const app = await startApp({ inFront: false });
    await app.sessionIs(ann);

    await app.press(press("accept"));
    const whileBehind = app.open.mock.calls.length;
    await app.comesToFront();

    expect(whileBehind).toBe(0);
    expect(app.open.mock.calls).toEqual([sent("accept")]);
  });

  it("Given a press older than 30 s when it could be sent, when the app is ready, then nothing is sent and the offer screen opens with its buttons", async () => {
    const late = await startApp();
    const inTime = await startApp();
    await late.press(press("accept"));
    await inTime.press(press("accept"));
    late.wait(30_001);
    inTime.wait(30_000);

    await late.sessionIs(ann);
    await inTime.sessionIs(ann);

    expect(late.open.mock.calls).toEqual([onlyOpened]);
    expect(inTime.open.mock.calls).toEqual([sent("accept")]);
  });
});

describe("Logs", () => {
  it("Given a press, when it is handled or fails, then no id, push text or token is logged", async () => {
    const said: string[] = [];
    for (const level of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        said.push(...args.map((arg) => (arg instanceof Error ? arg.message : String(arg))));
      });
    }
    const secrets = [
      ...Object.values(data).slice(2),
      NOTIFICATION,
      "push-1",
      "Lockout",
      "ann-token-1",
    ];
    const failing = fakePushDevice();
    const refuse = async () => {
      throw new Error(`Lockout · Brooklyn ${secrets.join(" ")}`);
    };
    failing.dismiss = refuse;
    failing.clearResponse = refuse;
    const works = await startApp();
    const fails = await startApp({ device: failing });

    for (const app of [works, fails]) {
      await app.sessionIs(ann);
      await app.press(press("accept"));
    }

    // Tidying up failed, the answer still goes.
    expect(works.open.mock.calls).toEqual([sent("accept")]);
    expect(fails.open.mock.calls).toEqual([sent("accept")]);
    for (const secret of secrets) expect(said.join("\n")).not.toContain(secret);
  });
});
