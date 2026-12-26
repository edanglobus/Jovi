// Spec: agent-os/specs/2026-12-24-0430-push-opens-job (B389): what a tap on a push opens and when, and which
// pushes show in front. React Native can't render here: a few lines stand in for React, the hook runs as it is.
// The phone is the fake PushDevice (arrive(data) answers whether the push would show).
import {
  type AuthSession,
  businessesFromToken,
  type ClientListedNotification,
  createSessionStore,
  notificationAudience,
  unconfiguredAuthClient,
} from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakePushDevice } from "./fake-push-device";
import { tapAction } from "./inbox";
import { createOfferPresses } from "./offer-press";
import { type PushDevice, type PushResponse, unavailablePushDevice } from "./push-device";

const seen = vi.hoisted(() => ({
  cells: [] as unknown[],
  next: 0,
  dirty: false,
  effects: [] as (() => void)[],
  cleanups: new Map<number, () => void>(),
  device: undefined as unknown,
  session: undefined as unknown,
  call: undefined as unknown,
  pathname: "/",
  businessId: undefined as string | undefined,
  router: { push: undefined as unknown, replace: undefined as unknown },
  appState: "active",
  appListeners: new Set<(state: string) => void>(),
}));

vi.mock("react", () => {
  const cell = <T>(first: () => T) => {
    const at = seen.next++;
    if (!(at in seen.cells)) seen.cells[at] = first();
    return { at, value: seen.cells[at] as T };
  };
  const same = (a?: unknown[], b?: unknown[]) =>
    a !== undefined && b !== undefined && a.every((one, i) => Object.is(one, b[i]));
  const useState = (first: unknown) => {
    const { at, value } = cell(() => (typeof first === "function" ? first() : first));
    const set = (to: unknown) => {
      const next = typeof to === "function" ? to(seen.cells[at]) : to;
      if (Object.is(next, seen.cells[at])) return;
      seen.cells[at] = next;
      seen.dirty = true;
    };
    return [value, set];
  };
  const useRef = (first: unknown) => cell(() => ({ current: first })).value;
  const useMemo = (make: () => unknown, deps: unknown[]) => {
    const { value } = cell(() => ({
      deps: undefined as unknown[] | undefined,
      made: undefined as unknown,
    }));
    if (!same(value.deps, deps)) Object.assign(value, { deps, made: make() });
    return value.made;
  };
  const useEffect = (run: () => unknown, deps?: unknown[]) => {
    const { at, value } = cell(() => ({ deps: undefined as unknown[] | undefined }));
    if (same(value.deps, deps)) return;
    value.deps = deps;
    seen.effects.push(() => {
      seen.cleanups.get(at)?.();
      const stop = run();
      if (typeof stop === "function") seen.cleanups.set(at, stop as () => void);
      else seen.cleanups.delete(at);
    });
  };
  return {
    useState,
    useRef,
    useMemo,
    useCallback: (run: unknown, deps: unknown[]) => useMemo(() => run, deps),
    useEffect,
    useSyncExternalStore: (subscribe: (l: () => void) => () => void, read: () => unknown) => {
      useEffect(
        () =>
          subscribe(() => {
            seen.dirty = true;
          }),
        [subscribe],
      );
      return read();
    },
  };
});
vi.mock("expo-router", () => {
  const router = {
    push: (href: unknown) => (seen.router.push as (h: unknown) => void)(href),
    replace: (href: unknown) => (seen.router.replace as (h: unknown) => void)(href),
  };
  return {
    router,
    useRouter: () => router,
    usePathname: () => seen.pathname,
    useGlobalSearchParams: () => ({ businessId: seen.businessId }),
  };
});
vi.mock("react-native", () => ({
  AppState: {
    get currentState() {
      return seen.appState;
    },
    addEventListener: (_: string, listener: (state: string) => void) => {
      seen.appListeners.add(listener);
      return { remove: () => seen.appListeners.delete(listener) };
    },
  },
}));
vi.mock("./hooks/use-phone-permission", () => {
  const device = new Proxy({}, { get: (_, key) => (seen.device as never)[key] });
  return { pushDevice: device, phonePermission: device };
});
vi.mock("../auth", async () => {
  const shared = await vi.importActual<typeof import("@jovi/shared")>("@jovi/shared");
  type Store = ReturnType<typeof createSessionStore>;
  const store = () => seen.session as Store;
  return {
    sessionStore: {
      state: () => store().state(),
      subscribe: (listener: () => void) => store().subscribe(listener),
    },
    useSignedIn: () => {
      const state = store().state();
      if (state.status !== "signed_in") return null;
      const { userId, accessToken } = state.session;
      return { userId, businesses: shared.businessesFromToken(accessToken) };
    },
    api: {
      call: (route: unknown, input: unknown) =>
        (seen.call as (...a: unknown[]) => unknown)(route, input),
    },
    valueOrThrow: shared.valueOrThrow,
    ApiFailure: shared.ApiFailure,
  };
});

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const NOTIFICATION = "0193b6a0-7c00-7000-8000-0000000000d1";
const SECOND = "0193b6a0-7c00-7000-8000-0000000000d2";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";

const part = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, "");
const tokenWith = (actions: string[]) =>
  `${part({ alg: "ES256" })}.${part({ businesses: { [BUSINESS]: actions, [OTHER_BUSINESS]: actions } })}.sig`;
const tech: AuthSession = { userId: ANN, accessToken: tokenWith([]) };
const owner: AuthSession = { userId: ANN, accessToken: tokenWith(["job.view_all", "team.manage"]) };
const dan: AuthSession = { userId: DAN, accessToken: tokenWith([]) };

const data = (changes: Record<string, unknown> = {}) => ({
  notificationId: NOTIFICATION,
  category: "job_offer",
  jobId: JOB as string | null,
  businessId: BUSINESS,
  userId: ANN,
  ...changes,
});
const tap = (changes: Record<string, unknown> = {}, action = "tap"): PushResponse => ({
  id: "push-1",
  action,
  data: data(changes),
});

const screen = (pathname: string, businessId = BUSINESS) => ({
  pathname,
  params: { jobId: JOB, businessId },
});
const offer = screen("/offer/[jobId]");
const job = screen("/job/[jobId]");
const ownerJob = screen("/owner-job/[jobId]");
const pastJob = screen("/past-job/[jobId]");

const push = vi.fn();
const replace = vi.fn();
const call = vi.fn();
/** Every route change, in any way. */
const opens = () => [...push.mock.calls, ...replace.mock.calls].map(([href]) => href);

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

type Arriving = { arrive: (data: unknown) => boolean | Promise<boolean> };

/**
 * The app with its root layout's hook. By default: on the Jobs tab, in front, the session still
 * loading until sessionIs().
 */
async function startApp({
  device = fakePushDevice(),
  pathname = "/jobs",
  businessId,
  inFront = true,
}: {
  device?: PushDevice;
  pathname?: string;
  businessId?: string;
  inFront?: boolean;
} = {}) {
  let change: (session: AuthSession | null) => void = () => undefined;
  let saved: AuthSession | null = null;
  const session = createSessionStore({
    ...unconfiguredAuthClient,
    getSession: async () => saved,
    onSessionChange: (listener) => {
      change = listener;
      return () => undefined;
    },
  });
  Object.assign(seen, {
    device,
    session,
    pathname,
    businessId,
    appState: inFront ? "active" : "background",
  });
  const { usePushTaps: runHook } = await import("./hooks/use-push-taps");

  async function render() {
    let rounds = 0;
    do {
      seen.dirty = false;
      seen.next = 0;
      runHook(session.state().status === "signed_in");
      for (const run of seen.effects.splice(0)) run();
      await settle();
    } while (seen.dirty && ++rounds < 20);
  }
  const unmount = () => {
    for (const stop of seen.cleanups.values()) stop();
    seen.cleanups.clear();
    seen.cells = [];
  };
  await render();

  const fake = device as ReturnType<typeof fakePushDevice>;
  return {
    device: fake,
    async sessionIs(next: AuthSession | null) {
      saved = next;
      await session.start();
      await render();
    },
    async sessionTurns(next: AuthSession | null) {
      change(next);
      await render();
    },
    async press(response: PushResponse) {
      fake.press(response);
      await render();
    },
    async shows(shownPath: string, shownBusiness?: string) {
      Object.assign(seen, { pathname: shownPath, businessId: shownBusiness });
      await render();
    },
    async app(state: "active" | "background") {
      seen.appState = state;
      for (const listener of [...seen.appListeners]) listener(state);
      await render();
    },
    async arrive(payload: unknown) {
      return await (fake as unknown as Arriving).arrive(payload);
    },
    async restart() {
      unmount();
      await render();
    },
  };
}

async function signedIn(session = tech, options: Parameters<typeof startApp>[0] = {}) {
  const app = await startApp(options);
  await app.sessionIs(session);
  return app;
}

function listen() {
  const said: string[] = [];
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      said.push(
        ...args.map((arg) =>
          arg instanceof Error
            ? `${arg.name} ${arg.message}`
            : (JSON.stringify(arg) ?? String(arg)),
        ),
      );
    });
  }
  return () => said.join("\n");
}

beforeEach(() => {
  vi.resetModules();
  push.mockReset();
  replace.mockReset();
  call.mockReset();
  call.mockResolvedValue({ ok: true, value: {} });
  Object.assign(seen, {
    cells: [],
    effects: [],
    cleanups: new Map(),
    appListeners: new Set(),
    call,
  });
  seen.router = { push, replace };
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const categories = [...Object.keys(notificationAudience), "unknown"];

describe("What a tap opens", () => {
  it.each(
    categories.flatMap((category) => [
      [category, "with", owner] as const,
      [category, "without", tech] as const,
    ]),
  )(
    "Given each category, with and without `job.view_all`, when a push with a job is tapped, then the same screen, job and business open as for its row in the notification center (%s, %s)",
    async (category, _, session) => {
      const row = {
        category,
        jobId: JOB,
        businessId: BUSINESS,
        readAt: null,
      } as ClientListedNotification;
      const fromInbox = tapAction(row, businessesFromToken(session.accessToken)).open;
      const app = await signedIn(session);

      await app.press(tap({ category: category === "unknown" ? "brand_new" : category }));

      expect(fromInbox).not.toBeNull();
      expect(opens()).toEqual([fromInbox]);
    },
  );

  it("Given a tech, when a `job_offer` push is tapped, then the offer screen of that job and business opens and no answer is sent", async () => {
    const app = await signedIn();

    await app.press(tap({ category: "job_offer" }));

    expect(push.mock.calls).toEqual([[offer]]);
    expect(call.mock.calls.map(([route]) => route.id)).toEqual(["readNotification"]);
  });

  it("Given a tech, when a `job_changed` push is tapped, then the job screen of that job and business opens", async () => {
    const app = await signedIn();

    await app.press(tap({ category: "job_changed" }));

    expect(push.mock.calls).toEqual([[job]]);
  });

  it("Given an owner, when an `invoice_email_failed` push is tapped, then the owner's job screen opens; an `evening_summary` push with a job opens Today", async () => {
    const app = await signedIn(owner);

    await app.press(tap({ category: "invoice_email_failed" }));
    await app.press(tap({ category: "evening_summary", notificationId: SECOND }));

    expect(opens()).toEqual([ownerJob, "/today"]);
  });

  // B584. Spec: agent-os/specs/2026-12-24-0925-owner-notices-open-job
  it.each([
    ["job_taken", ownerJob],
    ["job_not_taken", ownerJob],
    ["job_handed_back", ownerJob],
    ["job_stuck", ownerJob],
    ["job_added", ownerJob],
    ["job_closed", pastJob],
    ["fix_requested", pastJob],
  ])(
    "Given an owner, when a `%s` push is tapped, then the job itself opens",
    async (category, target) => {
      const app = await signedIn(owner);

      await app.press(tap({ category }));

      expect(push.mock.calls).toEqual([[target]]);
    },
  );

  it.each(["job_taken", "job_closed"])(
    "Given someone without `job.view_all`, when an owner push is tapped, then Today opens (%s)",
    async (category) => {
      const app = await signedIn(tech);

      await app.press(tap({ category }));

      expect(opens()).toEqual(["/today"]);
    },
  );

  it("Given Past job of that job is on top, when a `job_closed` push is tapped, then it replaces that screen", async () => {
    const app = await signedIn(owner, { pathname: `/past-job/${JOB}`, businessId: BUSINESS });

    await app.press(tap({ category: "job_closed" }));

    expect(replace.mock.calls).toEqual([[pastJob]]);
    expect(push).not.toHaveBeenCalled();
  });

  it.each(["evening_summary", "new_device_login", "export_ready", "brand_new"])(
    "Given a push with no job, when it is tapped, then the notification center opens (%s)",
    async (category) => {
      const app = await signedIn(owner);

      await app.press(tap({ category, jobId: null }));

      expect(opens()).toEqual(["/notifications"]);
    },
  );

  // B809. Spec: agent-os/specs/2026-12-26-2340-settle-up-day-reminder
  it("Given an owner, when a `settle_up_day` push is tapped, then Money opens and the notice is marked read", async () => {
    const app = await signedIn({ userId: ANN, accessToken: tokenWith(["balance.view_all"]) });

    await app.press(tap({ category: "settle_up_day", jobId: null }));

    expect(opens()).toEqual(["/money"]);
    expect(call.mock.calls.map(([route]) => route.id)).toEqual(["readNotification"]);
  });

  it("Given someone who may no longer see balances there, when a `settle_up_day` push is tapped, then the notification center opens and the notice stays unread", async () => {
    const app = await signedIn(tech);

    await app.press(tap({ category: "settle_up_day", jobId: null }));

    expect(opens()).toEqual(["/notifications"]);
    expect(call).not.toHaveBeenCalled();
  });

  it("Given a category this build does not know, when its push is tapped, then Today opens with a job, and the notification center without one", async () => {
    const app = await signedIn();

    await app.press(tap({ category: "brand_new" }));
    await app.press(tap({ category: "brand_new", jobId: null, notificationId: SECOND }));

    expect(opens()).toEqual(["/today", "/notifications"]);
  });

  it.each<[string, unknown]>([
    ["no data", null],
    ["data left out", undefined],
    ["text", JSON.stringify(data())],
    ["a missing notificationId", data({ notificationId: undefined })],
    ["a wrong notificationId", data({ notificationId: 7 })],
    ["a missing businessId", data({ businessId: undefined })],
    ["a wrong businessId", data({ businessId: "b-1" })],
    ["a missing userId", data({ userId: undefined })],
    ["a wrong userId", data({ userId: "" })],
    ["a missing jobId", data({ jobId: undefined })],
    ["a wrong jobId", data({ jobId: "../today" })],
    ["a missing category", data({ category: undefined })],
    ["a wrong category", data({ category: 7 })],
  ])(
    "Given `data` that is missing, text, or has a missing or wrong `notificationId`, `businessId`, `userId`, `jobId` or `category`, when it is tapped, then nothing opens and nothing throws (%s)",
    async (_, payload) => {
      const app = await signedIn();

      await app.press({ id: "push-1", action: "tap", data: payload });
      const afterBad = opens().length;
      // The reader still works.
      await app.press(tap({ notificationId: SECOND }));

      expect(afterBad).toBe(0);
      expect(opens()).toEqual([offer]);
    },
  );
});

describe("When it opens", () => {
  it("Given the app was killed, when a tap starts it, then the target opens once, after the session is known and Today has replaced the start route", async () => {
    const app = await startApp({ device: fakePushDevice({ kept: tap() }), pathname: "/" });
    const whileLoading = opens().length;
    await app.sessionIs(tech);
    const onStartRoute = opens().length;

    await app.shows("/today");
    await app.shows("/today");

    expect(whileLoading).toBe(0);
    expect(onStartRoute).toBe(0);
    expect(push.mock.calls).toEqual([[offer]]);
    expect(replace).not.toHaveBeenCalled();
  });

  it("Given the app is in the background or the phone locked, when a push is tapped, then the target opens only once the app is in front", async () => {
    const app = await signedIn(tech, { inFront: false });

    await app.press(tap());
    const whileBehind = opens().length;
    await app.app("active");

    expect(whileBehind).toBe(0);
    expect(opens()).toEqual([offer]);
  });

  it("Given the app is in front, when a push is tapped, then the target opens at once", async () => {
    const app = await signedIn();

    await app.press(tap());

    expect(opens()).toEqual([offer]);
  });

  it("Given a tap long before the app is ready, when it gets ready, then the target still opens", async () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-24T09:00:00.000Z"), toFake: ["Date"] });
    const app = await startApp({ inFront: false });
    await app.press(tap());

    vi.setSystemTime("2026-12-27T09:00:00.000Z");
    await app.sessionIs(tech);
    await app.app("active");

    expect(opens()).toEqual([offer]);
  });

  it("Given the same tap comes from the listener and as the kept response, or a push is pressed twice, when they are read, then the target opens once", async () => {
    const app = await startApp({ device: fakePushDevice({ kept: tap() }) });
    await app.press(tap());
    await app.sessionIs(tech);

    await app.press(tap());

    expect(opens()).toEqual([offer]);
  });

  it("Given two different pushes tapped before the app is ready, when it gets ready, then only the newest opens", async () => {
    const app = await startApp();

    await app.press(tap());
    await app.press(tap({ category: "job_changed", notificationId: SECOND }));
    await app.sessionIs(tech);

    expect(opens()).toEqual([job]);
  });

  it.each<[string, PushResponse, AuthSession | null]>([
    ["a tap that opens", tap(), tech],
    ["a tap for another person", tap(), dan],
    ["a tap while signed out", tap(), null],
    ["a tap with data this build can't read", tap({ businessId: "b-1" }), tech],
  ])(
    "Given any tap, when it is read, then the kept response is cleared and a restart of the reader opens nothing (%s)",
    async (_, response, session) => {
      const app = await startApp({ device: fakePushDevice({ kept: response }) });
      const clearedAtOnce = app.device.kept === null;
      await app.sessionIs(session);
      push.mockClear();

      await app.restart();

      expect(clearedAtOnce).toBe(true);
      expect(app.device.cleared).toBeGreaterThan(0);
      expect(opens()).toEqual([]);
    },
  );

  it.each(["accept", "decline"])(
    "Given Accept or Can't on an offer push, when it is pressed, then the tap reader opens nothing and clears nothing (%s)",
    async (action) => {
      const app = await signedIn();

      await app.press(tap({}, action));

      expect(opens()).toEqual([]);
      expect(app.device.cleared).toBe(0);
      expect(app.device.dismissed).toEqual([]);
      expect(call).not.toHaveBeenCalled();

      // The reader is there: a normal tap on the same push opens.
      await app.press(tap());
      expect(opens()).toEqual([offer]);
    },
  );

  // Guard: holds before B389.
  it("Given a tap on an offer push, when the offer button reader gets it, then it opens nothing and clears nothing", async () => {
    const device = fakePushDevice();
    const session = createSessionStore({ ...unconfiguredAuthClient, getSession: async () => tech });
    await session.start();
    const open = vi.fn();
    createOfferPresses({
      device,
      session,
      front: { isActive: () => true, subscribe: () => () => undefined },
      now: () => 0,
      open,
    }).start();

    device.press(tap());
    await settle();

    expect(open).not.toHaveBeenCalled();
    expect(device.cleared).toBe(0);
    expect(device.dismissed).toEqual([]);
  });

  it("Given a build without `expo-notifications`, when the app starts, then no tap is read and nothing throws", async () => {
    await expect(signedIn(tech, { device: unavailablePushDevice })).resolves.toBeDefined();

    expect(opens()).toEqual([]);
    expect(call).not.toHaveBeenCalled();
  });
});

describe("Where it lands", () => {
  it.each<[string, string, AuthSession]>([
    ["job_offer", "offer", tech],
    ["job_changed", "job", tech],
    ["fix_answered", "question-line", tech],
    ["invoice_email_failed", "owner-job", owner],
  ])(
    "Given the target is already on top for the same business, when it opens, then it replaces that screen; the same job of another business opens above it (%s)",
    async (category, route, session) => {
      const app = await signedIn(session, { pathname: `/${route}/${JOB}`, businessId: BUSINESS });

      await app.press(tap({ category }));
      await app.press(tap({ category, businessId: OTHER_BUSINESS, notificationId: SECOND }));

      expect(replace.mock.calls).toEqual([[screen(`/${route}/[jobId]`)]]);
      expect(push.mock.calls).toEqual([[screen(`/${route}/[jobId]`, OTHER_BUSINESS)]]);
    },
  );

  it.each<[string, string, Record<string, unknown>]>([
    ["Today", "/today", { category: "evening_summary" }],
    ["the notification center", "/notifications", { category: "evening_summary", jobId: null }],
  ])(
    "Given Today or the notification center is on top, when that is the target, then nothing is opened again (%s)",
    async (_, pathname, changes) => {
      const app = await signedIn(owner, { pathname });

      await app.press(tap(changes));
      const again = opens().length;
      // The reader works: another target still opens.
      await app.press(tap({ category: "invoice_email_failed", notificationId: SECOND }));

      expect(again).toBe(0);
      expect(opens()).toEqual([ownerJob]);
    },
  );

  it.each(["/today", "/notifications", `/close/${JOB}`, `/offer/${SECOND}`])(
    "Given any other screen is on top, when the target opens, then it opens above it (%s)",
    async (pathname) => {
      const app = await signedIn(tech, { pathname, businessId: BUSINESS });

      await app.press(tap());

      expect(push.mock.calls).toEqual([[offer]]);
      expect(replace).not.toHaveBeenCalled();
    },
  );
});

describe("Marked read", () => {
  const reads = () => call.mock.calls.map(([route, input]) => [route.id, input]);
  const read = ["readNotification", { params: { notificationId: NOTIFICATION } }];

  it("Given a tap that opens a job target, when it opens, then the notice is marked read once", async () => {
    const app = await startApp({ device: fakePushDevice({ kept: tap() }), inFront: false });
    await app.sessionIs(tech);
    const beforeItOpens = call.mock.calls.length;

    await app.app("active");
    await app.press(tap());

    expect(beforeItOpens).toBe(0);
    expect(reads()).toEqual([read]);
  });

  it("Given a tap that opens the notification center, when it opens, then the notice is not marked read", async () => {
    const app = await signedIn();

    await app.press(tap({ category: "new_device_login", jobId: null }));

    expect(opens()).toEqual(["/notifications"]);
    expect(call).not.toHaveBeenCalled();
  });

  it.each<[string, () => Promise<unknown>, string]>([
    [
      "the call throws",
      () => Promise.reject(new TypeError(`Lockout ${NOTIFICATION}`)),
      "TypeError",
    ],
    [
      "the API refuses",
      async () => ({ ok: false, error: { code: "service_unavailable" } }),
      "ApiFailure",
    ],
    ["no answer comes", () => new Promise(() => undefined), ""],
  ])(
    "Given marking read fails, when a push is tapped, then the target still opens and only the error's name is logged (%s)",
    async (_, answer, name) => {
      const said = listen();
      call.mockImplementation(answer);
      const app = await signedIn();

      await app.press(tap());

      expect(opens()).toEqual([offer]);
      expect(said()).toContain(name);
      for (const secret of ["Lockout", NOTIFICATION, JOB, BUSINESS, ANN]) {
        expect(said()).not.toContain(secret);
      }
    },
  );
});

describe("Shown while the app is open", () => {
  it("Given the app is open, when a push for the signed-in person arrives, then it is shown", async () => {
    const app = await signedIn();

    await expect(app.arrive(data())).resolves.toBe(true);
    // The rule is ours, not the package's "show all".
    await expect(app.arrive(data({ userId: DAN }))).resolves.toBe(false);
  });

  it("Given the session is still loading, or `data` this build can't read, when a push arrives, then it is shown", async () => {
    const app = await startApp();
    const whileLoading = await app.arrive(data({ userId: DAN }));
    await app.sessionIs(tech);

    for (const unreadable of [
      null,
      undefined,
      "text",
      {},
      data({ userId: 7 }),
      data({ userId: "x" }),
    ]) {
      await expect(app.arrive(unreadable)).resolves.toBe(true);
    }
    expect(whileLoading).toBe(true);
    // The same push once the session is known.
    await expect(app.arrive(data({ userId: DAN }))).resolves.toBe(false);
  });

  it("Given the person changes while the app runs, when the next push arrives, then the rule uses who is signed in now", async () => {
    const app = await signedIn();
    const annsFirst = await app.arrive(data());

    await app.sessionTurns(dan);

    expect(annsFirst).toBe(true);
    await expect(app.arrive(data())).resolves.toBe(false);
    await expect(app.arrive(data({ userId: DAN }))).resolves.toBe(true);
  });

  it("Given a push arrives in front, when it is shown, then no screen opens by itself", async () => {
    const app = await signedIn();

    const shown = await app.arrive(data());
    await app.shows("/jobs");

    expect(shown).toBe(true);
    expect(opens()).toEqual([]);
    expect(call).not.toHaveBeenCalled();
  });
});

describe("Permissions", () => {
  it("Given another person is signed in than the push was for, when it is tapped, then nothing opens and nothing is marked read", async () => {
    const app = await signedIn(dan);

    await app.press(tap());

    expect(opens()).toEqual([]);
    expect(call).not.toHaveBeenCalled();

    // The reader is there: a push for who is signed in opens.
    await app.press(tap({ userId: DAN, notificationId: SECOND }));
    expect(opens()).toEqual([offer]);
  });

  it.each([
    ["another person", dan],
    ["nobody", null],
  ])(
    "Given another person, or nobody, is signed in, when a push arrives in front, then it is not shown (%s)",
    async (_, session) => {
      const app = await startApp();
      await app.sessionIs(session);

      await expect(app.arrive(data())).resolves.toBe(false);
    },
  );

  it("Given nobody is signed in, when a push is tapped, then nothing opens, also after a later log in", async () => {
    const app = await startApp();
    await app.sessionIs(null);

    await app.press(tap());
    await app.sessionTurns(tech);
    await app.press(tap());

    expect(opens()).toEqual([]);
    expect(call).not.toHaveBeenCalled();

    // The reader is there: a new push opens.
    await app.press(tap({ notificationId: SECOND }));
    expect(opens()).toEqual([offer]);
  });

  it.each<[string, AuthSession | null, { pathname: string; inFront: boolean }]>([
    ["the session ends, waiting for the front", null, { pathname: "/jobs", inFront: false }],
    ["another signs in, waiting for the front", dan, { pathname: "/jobs", inFront: false }],
    ["the session ends, waiting for Today", null, { pathname: "/", inFront: true }],
    ["another signs in, waiting for Today", dan, { pathname: "/", inFront: true }],
  ])(
    "Given a tap waits, when the session ends or another person signs in before it opens, then it never opens (%s)",
    async (_, next, where) => {
      const app = await signedIn(tech, where);
      await app.press(tap());

      await app.sessionTurns(next);
      await app.shows("/today");
      await app.app("active");
      await app.sessionTurns(tech);
      await app.shows("/today");

      expect(opens()).toEqual([]);
      expect(call).not.toHaveBeenCalled();

      // The reader is there: a new push opens.
      await app.app("active");
      await app.press(tap({ notificationId: SECOND }));
      expect(opens()).toEqual([offer]);
    },
  );

  it("Given `data` with extra fields such as actions, a role or a path, when it is tapped, then they change nothing: rights come from the session", async () => {
    const app = await signedIn(tech);

    await app.press(
      tap({
        category: "estimate_approved",
        actions: { [BUSINESS]: ["job.view_all"] },
        role: "owner",
        path: `/owner-job/${JOB}`,
        pathname: "/owner-job/[jobId]",
      }),
    );

    // Only who sees every job gets the owner's screen; this token does not (B333).
    expect(opens()).toEqual([job]);
  });

  it("Given any tap or arrival, when it is handled or fails, then no id, push text or token is logged", async () => {
    const said = listen();
    const secrets = [
      NOTIFICATION,
      SECOND,
      JOB,
      BUSINESS,
      ANN,
      DAN,
      "push-1",
      "Lockout",
      tech.accessToken,
    ];
    const refuse = async () => {
      throw new Error(`Lockout · Brooklyn ${secrets.join(" ")}`);
    };
    const device = fakePushDevice();
    device.clearResponse = refuse;
    call.mockImplementation(refuse);
    const app = await signedIn(tech, { device });

    await app.press(tap({ title: "Lockout" }));
    await app.press(tap({ userId: DAN, notificationId: SECOND }));
    await app.press(tap({ businessId: "b-1" }));
    await app.arrive(data({ title: "Lockout" }));
    await app.arrive(data({ userId: DAN }));

    // Tidying up and marking read failed, the screen still opens.
    expect(opens()).toEqual([offer]);
    for (const secret of secrets) expect(said()).not.toContain(secret);
  });
});

describe("Wiring", () => {
  it("Given the root layout, then taps and the shown-in-front rule run for the whole app run, beside the offer buttons", () => {
    // A .tsx screen can't load here: read it as text. No @types/node in the app.
    const fs = (
      process as unknown as {
        getBuiltinModule: (id: "node:fs") => { readFileSync: (path: URL, as: "utf8") => string };
      }
    ).getBuiltinModule("node:fs");

    const layout = fs.readFileSync(new URL("../../app/_layout.tsx", import.meta.url), "utf8");
    // Before the first early return, so it also runs signed out and while loading.
    const always = layout.slice(
      layout.indexOf("function RootLayout"),
      layout.indexOf('screen === "loading"'),
    );

    expect(layout).toMatch(
      /import \{[^}]*\busePushTaps\b[^}]*\} from "\.\.\/features\/notifications"/,
    );
    expect(always).toContain('usePushTaps(screen === "tabs")');
    expect(always).toContain("useOfferPresses(");
  });
});
