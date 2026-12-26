// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (B324, the lines marked [W]). The My
// account page with its hooks in happy-dom, over a fake API that keeps an account and its exports as
// apps/api does (B323, B391, B303). What needs the real session is in src/session-end.dom.test.tsx.
// Assumed markup: `AccountPage` from the feature door; "Download my data" and "Delete my account"
// are buttons that start with those words; the delete opens a dialog (`role` dialog or alertdialog)
// with one text field per step, and buttons by their words. Log out is `logOut()` of the auth door.
import {
  type AccountDeletionBusiness,
  type BusinessActions,
  deleteMyAccount,
  EXPORT_INSTANT_MAX_JOBS,
  exportJobs,
  getAccountDeletion,
  getMyLogin,
  listMyBusinesses,
  queueJobsExport,
  type RouteContract,
  requestAccountDeletionCode,
  XLSX_MIME_TYPE,
} from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../../../i18n/en";
import { AccountPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const BRIGHT_HOME = "0193b6a0-7c00-7000-8000-00000000000a";
const FAST_FIX = "0193b6a0-7c00-7000-8000-00000000000b";
const CITY_CARE = "0193b6a0-7c00-7000-8000-00000000000c";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const NAMES: Record<string, string> = {
  [BRIGHT_HOME]: "Bright Home",
  [FAST_FIX]: "Fast Fix",
  [CITY_CARE]: "City Care",
};
const OWNER = ["business.manage", "job.view_all", "export.run"] as const;
/** Sees every job but may not export them. */
const DISPATCHER = ["job.view_all", "job.assign"] as const;
const TECH = ["job.accept", "balance.view_own"] as const;
const EMAIL = "avi@example.com";
const USERNAME = "avi.cohen";
const CODE = "482917";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Body = { id?: string; businessId?: string; code?: string };
type Input = { params?: unknown; query?: unknown; body?: Body };
type Answer =
  | { ok: true; value: unknown }
  | { ok: false; status?: number; error: { code: string; message: string } };
const fail = (status: number, code: string): Answer => ({
  ok: false,
  status,
  error: { code, message: code },
});
const noAnswer: Answer = {
  ok: false,
  error: { code: "service_unavailable", message: "Can't reach the API" },
};

const api = vi.hoisted(() => ({
  call: async (_route: unknown, _input: unknown): Promise<unknown> => undefined,
}));
vi.mock("../../../api", () => ({
  getApi: () => ({ call: (route: unknown, input: unknown) => api.call(route, input) }),
}));
const auth = vi.hoisted(() => ({
  businesses: {} as Record<string, readonly string[]>,
  logOut: async (): Promise<void> => undefined,
}));
vi.mock("../../auth", () => ({
  useBusinesses: () => auth.businesses,
  useUserId: () => "user-avi",
  logOut: () => auth.logOut(),
}));

const business = (parts: Partial<AccountDeletionBusiness> = {}): AccountDeletionBusiness => ({
  businessId: BRIGHT_HOME,
  name: "Bright Home",
  closes: false,
  balances: [],
  startedJobs: 0,
  ...parts,
});
const daniOwes = { techId: DANI, techName: "Dani", balanceCents: -31_000 };
const mikeIsOwed = { techId: MIKE, techName: "Mike", balanceCents: 8_500 };

/** The account and exports as the API keeps them. Tests change it before pressing. */
function newWorld() {
  return {
    businesses: [business({ closes: true })],
    jobs: 12,
    codesSent: 0,
    isDeleted: false,
    calls: [] as { id: string; input: Input }[],
    /** Answers instead of the work, once each, by route id (and business for the queue). */
    planned: new Map<string, Answer>(),
    holds: new Map<string, Promise<void>>(),
  };
}
let world = newWorld();

const routes: Record<string, (body: Body) => Answer> = {
  [getMyLogin.id]: () => ({ ok: true, value: { email: EMAIL, username: USERNAME } }),
  [listMyBusinesses.id]: () => ({
    ok: true,
    value: {
      businesses: Object.keys(auth.businesses).map((id) => ({
        id,
        name: NAMES[id],
        owner: true,
        features: [],
      })),
    },
  }),
  [getAccountDeletion.id]: () => {
    const { businesses } = world;
    const isOpen = businesses.some((one) => one.balances.length > 0 || one.startedJobs > 0);
    return { ok: true, value: { canDelete: !isOpen, businesses } };
  },
  [requestAccountDeletionCode.id]: () => {
    if (world.isDeleted) return fail(409, "no_login_email");
    world.codesSent += 1;
    return { ok: true, value: { resendAfterSeconds: 30, expiresInSeconds: 600 } };
  },
  [deleteMyAccount.id]: ({ code }) => {
    if (!world.isDeleted && (code !== CODE || world.codesSent === 0)) {
      return fail(422, "code_invalid");
    }
    const closedBusinessIds = world.businesses.map((one) => one.businessId);
    world.isDeleted = true;
    world.businesses = [];
    return { ok: true, value: { deletedAt: "2026-12-22T15:05:00.000Z", closedBusinessIds } };
  },
  [exportJobs.id]: () => {
    const isRefused = Object.values(auth.businesses).some(
      (actions) => actions.includes("job.view_all") && !actions.includes("export.run"),
    );
    if (isRefused) return fail(403, "permission_denied");
    if (world.jobs > EXPORT_INSTANT_MAX_JOBS) return fail(422, "export_too_large");
    const file = { fileBase64: "UEsDBA==", mimeType: XLSX_MIME_TYPE };
    return { ok: true, value: { ...file, jobs: world.jobs, totals: [] } };
  },
  [queueJobsExport.id]: ({ id, businessId = "" }) => {
    if (!auth.businesses[businessId]?.includes("export.run")) return fail(403, "permission_denied");
    const times = { createdAt: "2026-12-22T15:00:00.000Z", readyAt: null, expiresAt: null };
    const saved = { id, businessId, state: "building", jobs: world.jobs, ...times };
    return { ok: true, value: { export: saved } };
  },
};

async function answer(route: RouteContract, input: Input): Promise<Answer> {
  world.calls.push({ id: route.id, input });
  const work = routes[route.id];
  if (!work) throw new Error(`My account never calls ${route.id}`);
  route.body?.parse(input.body);
  const key = `${route.id} ${input.body?.businessId ?? ""}`.trim();
  const given = world.planned.get(key) ?? work(input.body ?? {});
  world.planned.delete(key);
  await world.holds.get(route.id);
  return given.ok ? { ok: true, value: route.response.schema?.parse(given.value) } : given;
}
const callsOf = (route: RouteContract) =>
  world.calls.filter((one) => one.id === route.id).map((one) => one.input);
/** The route's next answers wait until the returned function runs. */
function hold(route: RouteContract) {
  let release: () => void = () => undefined;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  world.holds.set(route.id, wait);
  return async () => {
    world.holds.delete(route.id);
    release();
    await settle();
  };
}

let host: HTMLElement;
let root: Root;
const logOut = vi.fn(async (): Promise<void> => undefined);
/** Files the page downloaded, by name. */
let downloads: string[] = [];

const settle = async (ms = 5) => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  }
};
async function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const rootRoute = createRootRoute();
  const page = createRoute({
    getParentRoute: () => rootRoute,
    path: "/settings/account",
    component: AccountPage,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ["/settings/account"] }),
  });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router as never} />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const words = (node: Element | null | undefined) =>
  node?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const shown = () => words(document.body);
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"]');
const inDialog = () => words(dialog());
const button = (name: string, scope: ParentNode | null = document) =>
  [...(scope?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
/** A row of the Your data card: its button starts with the row's name. */
const row = (name: string) =>
  [...host.querySelectorAll<HTMLButtonElement>("button")].find((one) =>
    words(one).startsWith(name),
  );
const input = () => dialog()?.querySelector("input") ?? null;

async function press(target: HTMLElement | null | undefined) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}
async function type(text: string) {
  const target = input();
  if (!target) throw new Error("no field to type in");
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setValue?.call(target, text);
    target.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}
async function pressEscape() {
  const inside = dialog()?.contains(document.activeElement) ? document.activeElement : dialog();
  act(() => {
    inside?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
  });
  await settle();
}

async function openDelete() {
  await show();
  await press(row("Delete my account"));
}
async function askCode() {
  await type("DELETE");
  await press(button("Delete my account", dialog()));
}
async function atCode() {
  await openDelete();
  await askCode();
  await type(CODE);
}
const pressDelete = () => press(button("Delete my account", dialog()));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-22T15:00:00Z"));
  world = newWorld();
  api.call = (route, given) => answer(route as RouteContract, given as Input);
  auth.businesses = { [BRIGHT_HOME]: OWNER } satisfies BusinessActions;
  logOut.mockReset().mockResolvedValue(undefined);
  auth.logOut = logOut;
  downloads = [];
  URL.createObjectURL = vi.fn(() => "blob:jovi/1");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download);
  });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Find it (B324)", () => {
  it('Given Avi is on Settings, when he picks My account, then `/settings/account` shows his email, his username, "Download my data" and "Delete my account"', async () => {
    await show();

    const picked = [...host.querySelectorAll('a, [role="tab"]')].find(
      (one) =>
        one.getAttribute("aria-current") === "page" || one.getAttribute("aria-selected") === "true",
    );
    expect(words(picked)).toBe("My account");
    expect(shown()).toContain(EMAIL);
    expect(shown()).toContain(USERNAME);
    expect(row("Download my data")).toBeDefined();
    expect(row("Delete my account")).toBeDefined();
    expect(callsOf(getMyLogin)).toEqual([{}]);
  });
});

describe("What is erased and what blocks (B324)", () => {
  it('Given Dani has nothing open, when delete opens, then it says that login, name, email and phone go, that it can\'t be undone, that money lines stay as "Removed person", and that data can be downloaded first', async () => {
    await openDelete();

    expect(inDialog()).toContain("Delete your account?");
    expect(inDialog()).toMatch(/login, name, email and phone/i);
    expect(inDialog()).toMatch(/can(no|')t be undone/i);
    expect(inDialog()).toMatch(/money lines.*Removed person/i);
    expect(inDialog()).toMatch(/download/i);
    expect(inDialog()).toContain("Type DELETE to confirm");
    expect(button("Delete my account", dialog())).toBeDefined();
  });

  it('Given nothing blocks, when delete opens, then each listed business has its own line "$0.00 open in Bright Home"; while something blocks, no $0.00 line shows', async () => {
    const fastFix = { businessId: FAST_FIX, name: "Fast Fix" };
    world.businesses = [business(), business(fastFix)];
    await openDelete();
    const clear = inDialog();
    await press(button("Cancel", dialog()));
    world.businesses = [business(), business({ ...fastFix, startedJobs: 1 })];

    await press(row("Delete my account"));

    expect(clear).toContain("$0.00 open in Bright Home");
    expect(clear).toContain("$0.00 open in Fast Fix");
    expect(inDialog()).toContain("Fast Fix");
    expect(inDialog()).not.toContain("$0.00");
  });

  it("Given Avi is the sole owner of Bright Home, when delete opens, then it says that Bright Home closes, its techs lose access, and its jobs, customers and money records are kept, not erased, and no one can open them; it promises no days to undo it", async () => {
    await openDelete();

    expect(inDialog()).toMatch(/Bright Home.*closes/i);
    expect(inDialog()).toMatch(/techs lose access/i);
    expect(inDialog()).toMatch(/jobs, customers and money records are kept, not erased/i);
    expect(inDialog()).toMatch(/no one can open them/i);
    expect(inDialog()).not.toMatch(/\bdays?\b|change your mind/i);
  });

  it("Given Avi has a co-owner, when delete opens, then no line says that the business closes", async () => {
    world.businesses = [business({ closes: false })];

    await openDelete();

    expect(inDialog()).toContain("Bright Home");
    expect(inDialog()).not.toMatch(/closes|lose access/i);
  });

  it('Given Dani owes $310 and Mike is owed $85, when Avi opens delete, then "Dani owes $310.00" and "Mike is owed $85.00" come first and there is no DELETE field or delete button', async () => {
    world.businesses = [business({ closes: true, balances: [daniOwes, mikeIsOwed] })];

    await openDelete();

    const at = (text: string) => inDialog().indexOf(text);
    expect(at("Dani owes $310.00")).toBeGreaterThan(-1);
    expect(at("Mike is owed $85.00")).toBeGreaterThan(at("Dani owes $310.00"));
    // Before anything else the dialog lists.
    expect(at("Removed person") === -1 || at("Removed person") > at("Mike is owed")).toBe(true);
    expect(input()).toBeNull();
    expect(button("Delete my account", dialog())).toBeUndefined();
  });

  it('Given a balance of a removed person, when it is listed, then its name reads "Removed person"', async () => {
    const removed = { techId: MIKE, techName: null, balanceCents: -1_200 };
    world.businesses = [business({ closes: true, balances: [removed] })];

    await openDelete();

    expect(inDialog()).toContain("Removed person owes $12.00");
  });

  it("Given a job on the way or arrived blocks, when delete opens, then a line names the business and how many jobs, after the balances, and there is no delete button", async () => {
    world.businesses = [business({ closes: true, balances: [daniOwes], startedJobs: 2 })];

    await openDelete();

    const jobs = /2 [^.]*jobs[^.]*Bright Home|Bright Home[^.]*2 [^.]*jobs/.exec(inDialog());
    expect(jobs?.index).toBeGreaterThan(inDialog().indexOf("Dani owes $310.00"));
    expect(input()).toBeNull();
    expect(button("Delete my account", dialog())).toBeUndefined();
  });

  it.each([
    ["no network", noAnswer],
    ["a busy database", fail(503, "database_busy")],
  ])(
    "Given the read fails or there is no network (%s), when delete opens, then it says so with Try again and there is no delete button",
    async (_, given) => {
      await show();
      world.planned.set(getAccountDeletion.id, given);

      await press(row("Delete my account"));
      const failed = { text: inDialog(), button: button("Delete my account", dialog()) };
      await press(button("Try again", dialog()));

      expect(failed.text).not.toBe("");
      expect(failed.button).toBeUndefined();
      expect(input()).not.toBeNull();
      expect(button("Delete my account", dialog())).toBeDefined();
    },
  );
});

describe("Permissions (B324)", () => {
  it("Given Dani is a tech, when delete opens, then only her own balance shows", async () => {
    // Her business does not close, so the API lists her balance and no one else's.
    auth.businesses = { [BRIGHT_HOME]: TECH, [FAST_FIX]: OWNER };
    world.businesses = [business({ balances: [daniOwes] })];

    await openDelete();

    expect(inDialog().match(/\$[\d.,]+\d/g)).toEqual(["$310.00"]);
    expect(callsOf(getAccountDeletion).every((one) => Object.keys(one).length === 0)).toBe(true);
  });
});

describe("Download first (B324)", () => {
  const download = async () => {
    await show();
    await press(row("Download my data"));
  };

  it('Given 2,000 jobs or fewer, when "Download my data" is pressed, then `exportJobs` is asked once with no filter and the file downloads', async () => {
    world.jobs = 2_000;

    await download();

    expect(callsOf(exportJobs)).toEqual([{ body: {} }]);
    expect(callsOf(queueJobsExport)).toEqual([]);
    expect(downloads).toEqual([expect.stringMatching(/\.xlsx$/)]);
  });

  it("Given `exportJobs` answers `export_too_large`, when the person has `export.run` in two businesses, then one export is queued for each, the screen says to wait for the notice before deleting, and a business without `export.run` is named as not included", async () => {
    auth.businesses = { [BRIGHT_HOME]: OWNER, [FAST_FIX]: OWNER, [CITY_CARE]: TECH };
    world.businesses = Object.entries(NAMES).map(([businessId, name]) =>
      business({ businessId, name }),
    );
    world.jobs = 2_001;

    await download();

    const queued = callsOf(queueJobsExport).map((one) => one.body);
    expect(queued).toEqual([
      { id: expect.stringMatching(UUID), businessId: BRIGHT_HOME },
      { id: expect.stringMatching(UUID), businessId: FAST_FIX },
    ]);
    expect(queued[0]?.id).not.toBe(queued[1]?.id);
    expect(shown()).toMatch(/wait.*(before you delete|before deleting)/i);
    expect(shown()).toMatch(/City Care.*not included|not included.*City Care/i);
    expect(downloads).toEqual([]);
  });

  it("Given that answer and no `export.run`, then nothing is queued and the screen points to History, month by month", async () => {
    auth.businesses = { [BRIGHT_HOME]: TECH };
    world.jobs = 2_001;

    await download();

    expect(callsOf(exportJobs)).toHaveLength(1);
    expect(callsOf(queueJobsExport)).toEqual([]);
    expect(shown()).toMatch(/History/);
    expect(shown()).toMatch(/month/i);
    expect(button("Try again")).toBeUndefined();
  });

  it.each([
    ["too many exports", fail(429, "too_many_exports")],
    ["no answer", noAnswer],
  ])(
    "Given two exports are queued and one fails (%s), then that business is named, and Try again sends only that one with the same id",
    async (_, given) => {
      auth.businesses = { [BRIGHT_HOME]: OWNER, [FAST_FIX]: OWNER };
      world.businesses = [business(), business({ businessId: FAST_FIX, name: "Fast Fix" })];
      world.jobs = 2_001;
      world.planned.set(`${queueJobsExport.id} ${FAST_FIX}`, given);

      await download();
      const failed = shown();
      await press(button("Try again"));

      const [, second, third, ...more] = callsOf(queueJobsExport).map((one) => one.body);
      expect(failed).toContain("Fast Fix");
      // Bright Home's file is being built: it can't be opened after the delete.
      expect(failed).toMatch(/wait.*before you delete/i);
      expect(second?.businessId).toBe(FAST_FIX);
      expect(third).toEqual(second);
      expect(more).toEqual([]);
      expect(callsOf(exportJobs)).toHaveLength(1);
      expect(button("Try again")).toBeUndefined();
    },
  );

  it("Given `exportJobs` answers `permission_denied`, then the screen names the businesses whose jobs can't be downloaded, points to History and has no Try again", async () => {
    auth.businesses = { [BRIGHT_HOME]: OWNER, [FAST_FIX]: DISPATCHER };
    world.businesses = [business(), business({ businessId: FAST_FIX, name: "Fast Fix" })];

    await download();

    expect(shown()).toContain("Fast Fix");
    expect(shown()).not.toContain("Bright Home");
    expect(shown()).toMatch(/History/);
    expect(button("Try again")).toBeUndefined();
    expect(callsOf(queueJobsExport)).toEqual([]);
  });

  it.each([
    ["no network", noAnswer],
    ["a 5xx", fail(503, "database_busy")],
  ])(
    "Given the export fails for another reason (%s), then an error with Try again shows, and delete still works",
    async (_, given) => {
      world.planned.set(exportJobs.id, given);

      await download();
      const hasTryAgain = button("Try again") !== undefined;
      await press(row("Delete my account"));
      await askCode();
      await type(CODE);
      await pressDelete();

      expect(hasTryAgain).toBe(true);
      expect(world.isDeleted).toBe(true);
      expect(logOut).toHaveBeenCalledTimes(1);
    },
  );

  it("Given no export was made, when the person deletes, then nothing stops them", async () => {
    await atCode();

    await pressDelete();

    expect(callsOf(exportJobs)).toEqual([]);
    expect(callsOf(deleteMyAccount)).toEqual([{ body: { code: CODE } }]);
    expect(logOut).toHaveBeenCalledTimes(1);
  });
});

describe("What the answers say (B324)", () => {
  it("Given the code step, then it shows the login email, and a new code can be asked for after 30 seconds", async () => {
    await openDelete();
    await askCode();
    const newCode = () => button("Send a new code", dialog());
    const early = newCode();
    const isOffEarly = !early || early.disabled || early.getAttribute("aria-disabled") === "true";

    await settle(6_100);
    await press(newCode());

    expect(inDialog()).toContain(`Sent to ${EMAIL}`);
    expect(isOffEarly).toBe(true);
    expect(world.codesSent).toBe(2);
  });

  it.each([
    ["send", fail(429, "rate_limited"), "Too many codes. Try again later."],
    ["delete", fail(422, "code_invalid"), "That code didn't work. Ask for a new one."],
    ["delete", fail(429, "rate_limited"), "Too many tries. Wait a few minutes, then try again."],
  ])(
    "Given the %s is refused, then its message shows and Avi stays signed in",
    async (call, given, message) => {
      await openDelete();
      if (call === "send") world.planned.set(requestAccountDeletionCode.id, given);
      else world.planned.set(deleteMyAccount.id, given);

      await askCode();
      if (call === "delete") {
        await type(CODE);
        await pressDelete();
      }

      expect(inDialog()).toContain(message);
      expect(logOut).not.toHaveBeenCalled();
    },
  );

  it('Given the send answers `no_login_email`, then "This account has no login email. If you just deleted it, log out." shows with Log out and no Try again', async () => {
    await openDelete();
    world.planned.set(requestAccountDeletionCode.id, fail(409, "no_login_email"));

    await askCode();
    const text = inDialog();
    const tryAgain = button("Try again", dialog());
    await press(button("Log out", dialog()));

    expect(text).toContain("This account has no login email. If you just deleted it, log out.");
    expect(tryAgain).toBeUndefined();
    expect(logOut).toHaveBeenCalledTimes(1);
  });

  it('Given the delete got no answer, then "We don\'t know yet if your account was deleted" shows and Try again sends the same code', async () => {
    await atCode();
    world.planned.set(deleteMyAccount.id, noAnswer);

    await pressDelete();
    const text = inDialog();
    await press(button("Try again", dialog()));

    expect(text).toContain("We don't know yet if your account was deleted");
    expect(callsOf(deleteMyAccount)).toEqual([{ body: { code: CODE } }, { body: { code: CODE } }]);
    expect(logOut).toHaveBeenCalledTimes(1);
  });

  it("Given a delete with no answer, when the check before Try again fails, then it never says that nothing was sent", async () => {
    await atCode();
    world.planned.set(deleteMyAccount.id, noAnswer);
    await pressDelete();
    world.planned.set(getAccountDeletion.id, noAnswer);

    await press(button("Try again", dialog()));

    expect(callsOf(deleteMyAccount)).toHaveLength(1);
    expect(inDialog()).toContain("We don't know yet if your account was deleted");
    expect(inDialog()).toMatch(/couldn't check/i);
    expect(inDialog()).not.toMatch(/nothing was sent/i);
  });
});

describe("Cancel, Escape and back (B324)", () => {
  it("Given the delete is on its way, when the person presses Cancel, Escape or back, then it stays open until the answer", async () => {
    await atCode();
    const release = hold(deleteMyAccount);

    await pressDelete();
    await pressEscape();
    const cancel = button("Cancel", dialog());
    if (cancel) await press(cancel);
    const isOpen = dialog() !== null;
    const loggedOutEarly = logOut.mock.calls.length;
    await release();

    expect(callsOf(deleteMyAccount)).toHaveLength(1);
    expect(isOpen).toBe(true);
    expect(loggedOutEarly).toBe(0);
    expect(logOut).toHaveBeenCalledTimes(1);
  });

  it.each(["Cancel", "Escape"])(
    "Given Cancel before any delete was sent (%s), then nothing was deleted, and opening again starts at step 1 with empty fields",
    async (how) => {
      await atCode();

      if (how === "Escape") await pressEscape();
      else await press(button("Cancel", dialog()));
      const isClosed = dialog() === null;
      await press(row("Delete my account"));
      const step1 = { text: inDialog(), value: input()?.value };
      await askCode();

      expect(isClosed).toBe(true);
      expect(callsOf(deleteMyAccount)).toEqual([]);
      expect(step1.text).toContain("Type DELETE to confirm");
      expect(step1.value).toBe("");
      expect(input()?.value).toBe("");
    },
  );
});

describe("Log out after (B324)", () => {
  it('Given log out fails after the 200, then only "Your account is deleted" with Try again shows, it can\'t be closed, and Try again calls log out and not the delete', async () => {
    await atCode();
    logOut.mockRejectedValueOnce(new Error("Log out failed. Try again"));

    await pressDelete();
    const failed = inDialog();
    const buttons = [...(dialog()?.querySelectorAll("button") ?? [])].map(words);
    const field = input();
    await pressEscape();
    const isOpen = dialog() !== null;
    await press(button("Try again", dialog()));

    expect(failed).toContain("Your account is deleted");
    expect(failed).toContain("We couldn't log you out on this browser");
    expect(failed).not.toMatch(/DELETE|Sent to/);
    expect(buttons).toEqual(["Try again"]);
    expect(field).toBeNull();
    expect(isOpen).toBe(true);
    expect(logOut).toHaveBeenCalledTimes(2);
    expect(callsOf(deleteMyAccount)).toHaveLength(1);
  });
});

describe("Nothing is kept or logged (B324)", () => {
  it("Given any step or failure, then no log line, URL or saved value holds the code or the email", async () => {
    const lines: unknown[][] = [];
    for (const level of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, level).mockImplementation((...parts) => void lines.push(parts));
    }
    await atCode();
    for (const given of [noAnswer, fail(429, "rate_limited"), fail(500, "internal_error")]) {
      world.planned.set(deleteMyAccount.id, given);
      await press(button("Try again", dialog()) ?? button("Delete my account", dialog()));
    }
    logOut.mockRejectedValueOnce(new Error("Log out failed. Try again"));
    await press(button("Try again", dialog()) ?? button("Delete my account", dialog()));

    const inUrls = world.calls.map(({ input: { params, query } }) => ({ params, query }));
    const kept = [
      JSON.stringify(lines),
      JSON.stringify(inUrls),
      location.href,
      JSON.stringify({ ...sessionStorage }),
      JSON.stringify({ ...localStorage }),
    ];
    expect(callsOf(deleteMyAccount)).toHaveLength(4);
    for (const text of kept) {
      expect(text).not.toContain(CODE);
      expect(text).not.toContain(EMAIL);
    }
  });
});

describe("Words (B324)", () => {
  /** Every text of the web as a pattern: `{name}` stands for anything. */
  const patterns = Object.values(en)
    .flatMap((text) => (typeof text === "string" ? [text] : Object.values(text)))
    .map((text) => text.trim().replace(/[.*+?^$()|[\]\\]/g, "\\$&"))
    // A text that is only a value ("{name}") would let any words pass.
    .filter((text) => /[a-z]{2}/i.test(text.replace(/\{\w+\}/g, "")))
    .map((text) => new RegExp(`^${text.replace(/\{\w+\}/g, "[\\s\\S]+")}$`));
  const TRADE = /\b(lock|locks|locksmiths?|lockouts?|keys?|rekey|plumb\w*|electric\w*|hvac)\b/i;
  /** The words of each element that holds text itself, and each label only a screen reader hears. */
  function partsOf(scope: Element) {
    const elements = [...scope.querySelectorAll("*")];
    const own = elements.filter((one) =>
      [...one.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim()),
    );
    const labels = elements.map((one) => one.getAttribute("aria-label") ?? "");
    return [...own.map(words), ...labels].filter((part) => part !== "");
  }

  it("Given every word on these screens, then it comes from `t()` and names no trade", async () => {
    const parts: string[] = [];
    const look = () => parts.push(...partsOf(document.body));
    await openDelete();
    look();
    await askCode();
    look();
    await type(CODE);
    world.planned.set(deleteMyAccount.id, noAnswer);
    await pressDelete();
    look();
    await pressEscape();
    world.businesses = [business({ closes: true, balances: [daniOwes], startedJobs: 1 })];
    await press(row("Delete my account"));
    look();

    // What the API answered, and what the person types: the code shows one digit a box.
    const data = new Set([EMAIL, USERNAME, "DELETE", ...CODE]);
    const texts = [...new Set(parts)].filter((part) => !data.has(part));
    expect(texts.length).toBeGreaterThan(15);
    for (const part of texts) {
      expect(
        patterns.some((pattern) => pattern.test(part)),
        part,
      ).toBe(true);
      expect(part).not.toMatch(TRADE);
    }
  });
});
