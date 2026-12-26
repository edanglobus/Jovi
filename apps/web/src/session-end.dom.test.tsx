// Spec: agent-os/specs/2026-12-22-1100-clear-reads-on-sign-out. The whole page as the browser
// starts it (main.tsx: real router, session, API client and query client) on a stubbed fetch, with
// two owners on one tab. No network. Three thin wraps let the test look in: every QueryClient made
// is kept, the router sits in a `[data-page]` box (a new box node = the page was mounted again),
// and every React root is kept so the test can close the page.
import { getHealth, type JobListItem, type PhoneE164, PRODUCT_NAME } from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  API_URL,
  CODE,
  CONFIGURED,
  type memoryStorage,
  type Person,
  STAY_LOGGED_IN,
  SUPABASE_URL,
  stubBrowser,
} from "../test/auth.fake";
import { tablePage } from "../test/jobs-table.fake";
import { createSessionServers, type SessionServers } from "../test/session-servers.fake";
import { t } from "./i18n";
// First load is slow: here, not in the first test's time (B362).
import "./router";

const made = vi.hoisted(() => ({ clients: [] as unknown[], roots: [] as unknown[] }));
vi.mock("@tanstack/react-query", async (importOriginal) => {
  const real = await importOriginal<typeof import("@tanstack/react-query")>();
  class KeptQueryClient extends real.QueryClient {
    constructor(...args: ConstructorParameters<typeof real.QueryClient>) {
      super(...args);
      made.clients.push(this);
    }
  }
  return { ...real, QueryClient: KeptQueryClient };
});
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const real = await importOriginal<typeof import("@tanstack/react-router")>();
  const { createElement } = await import("react");
  const RouterProvider = (props: Parameters<typeof real.RouterProvider>[0]) =>
    createElement("div", { "data-page": "" }, createElement(real.RouterProvider, props));
  return { ...real, RouterProvider };
});
vi.mock("react-dom/client", async (importOriginal) => {
  const real = await importOriginal<typeof import("react-dom/client")>();
  const createRoot: typeof real.createRoot = (...args) => {
    const root = real.createRoot(...args);
    made.roots.push(root);
    return root;
  };
  return { ...real, createRoot };
});

// The whole page starts in each test, slower than a unit test on a busy machine.
vi.setConfig({ testTimeout: 20_000 });

/** Where supabase-js keeps the session, and the name of its own channel between tabs. */
const SESSION_KEY = `sb-${new URL(SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
/** Where a tab says who logged out (B394). */
const LOG_OUT_CHANNEL = "jovi.log-out";
const BUSINESS_1 = "0193b6a0-7c00-7000-8000-00000000000a";
const BUSINESS_2 = "0193b6a0-7c00-7000-8000-00000000000b";
const ACTIONS = [
  "business.manage",
  "customer.view",
  "job.create",
  "job.view_all",
] as const satisfies Person["businesses"][string];

interface Owner extends Person {
  phone: PhoneE164;
  login: string;
  businessId: string;
  businessName: string;
  customer: string;
  street: string;
  amountCents: number;
}
const ownerA: Owner = {
  userId: "user-a",
  phone: "+15552140101" as PhoneE164,
  businesses: { [BUSINESS_1]: ACTIONS },
  login: "alice.owner",
  businessId: BUSINESS_1,
  businessName: "Alpha Locks",
  customer: "Maria Lopez",
  street: "412 7th Ave",
  amountCents: 18_123,
};
const ownerB: Owner = {
  userId: "user-b",
  phone: "+15552140102" as PhoneE164,
  businesses: { [BUSINESS_2]: ACTIONS },
  login: "bob.owner",
  businessId: BUSINESS_2,
  businessName: "Beta Doors",
  customer: "Tom Becker",
  street: "88 Bay Ridge Pkwy",
  amountCents: 29_456,
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const businessOf = (owner: Owner, name = owner.businessName) => ({
  business: {
    id: owner.businessId,
    name,
    phone: null,
    address: null,
    timeZone: "America/Chicago",
    googlePlace: null,
    settleUp: { weekday: 5, nextOn: "2026-12-25" },
  },
});

const customerRow = (owner: Owner) => ({
  id: owner.businessId.replace(/.$/, "1"),
  businessId: owner.businessId,
  name: owner.customer,
  company: null,
  phone: "+17185550199",
  pastJobCount: 3,
  spentCents: owner.amountCents,
  lastAddress: owner.street,
  lastJob: null,
});

const jobRow = (owner: Owner): JobListItem => ({
  id: owner.businessId.replace(/.$/, "2"),
  businessId: owner.businessId,
  number: 1001,
  status: "done",
  urgent: false,
  jobType: { name: "Rekey", icon: "key" },
  customerId: customerRow(owner).id,
  customerName: owner.customer,
  address: owner.street,
  techId: null,
  techName: null,
  start: "2026-12-18T16:00:00.000Z",
  closedAt: "2026-12-18T17:00:00.000Z",
  amountCents: owner.amountCents,
  paymentMethod: "cash",
  unpaidInvoice: null,
});

/** The names the login read answers (B483), by person; none: the answer has no `name`. */
const loginNames = new Map<string, string>();

/** The API's good answer to one owner; every other route answers 404. */
function answerTo(owner: Owner, method: string, path: string, body: { name?: string }) {
  const answers: Record<string, unknown> = {
    "GET /v1/me/login": {
      email: `${owner.login}@example.com`,
      username: owner.login,
      ...(loginNames.has(owner.userId) ? { name: loginNames.get(owner.userId) } : {}),
    },
    "GET /v1/me/businesses": {
      businesses: [{ id: owner.businessId, name: owner.businessName, owner: true, features: [] }],
    },
    "POST /v1/customers/search": { items: [customerRow(owner)], nextCursor: null, total: 1 },
    "POST /v1/jobs/search": {
      items: [jobRow(owner)],
      nextCursor: null,
      totals: [
        { businessId: owner.businessId, jobs: 1, amountCents: owner.amountCents, unpaidCents: 0 },
      ],
    },
    "POST /v1/jobs-table/search": tablePage([jobRow(owner)]),
    "GET /v1/calendar": {
      timeZone: "America/Chicago",
      from: "2026-12-22",
      days: 1,
      techs: [],
      jobs: [],
    },
    // Delete my account (B324): the sole owner with nothing open, so the business closes too.
    "GET /v1/me/account-deletion": {
      canDelete: true,
      businesses: [
        {
          businessId: owner.businessId,
          name: owner.businessName,
          closes: true,
          balances: [],
          startedJobs: 0,
        },
      ],
    },
    "POST /v1/me/delete/codes": { resendAfterSeconds: 30, expiresInSeconds: 600 },
    "POST /v1/me/delete": {
      deletedAt: "2026-12-22T15:05:00.000Z",
      closedBusinessIds: [owner.businessId],
    },
    [`GET /v1/businesses/${owner.businessId}`]: businessOf(owner),
    [`PATCH /v1/businesses/${owner.businessId}`]: businessOf(owner, body.name),
  };
  const answer = answers[`${method} ${path}`];
  return answer ? json(200, answer) : json(404, { error: { code: "not_found", message: "No" } });
}

const ownerOf = (init: RequestInit | undefined): Owner => {
  const token = new Headers(init?.headers).get("authorization")?.split(".")[1] ?? "";
  const { sub } = JSON.parse(atob(token.replace(/-/g, "+").replace(/_/g, "/"))) as { sub: string };
  return sub === ownerA.userId ? ownerA : ownerB;
};

interface Call {
  owner: Owner;
  call: string;
}

type Tab = ReturnType<typeof memoryStorage>;
interface OpenOptions {
  tab?: Tab;
  stayLoggedIn?: boolean;
  /** The box at log in. Default: ticked where it is offered. */
  remember?: boolean;
  /** A cookie jar, sessions that die and answers that wait (B394). */
  servers?: SessionServers;
  logOutFails?: boolean;
  /** Supabase refuses the refresh token: the session is dead. */
  refreshDies?: boolean;
}

/** Opens the page on this tab. `logInAs`, `hold` and the rest drive it from outside. */
async function openPage(options: OpenOptions = {}) {
  let person = ownerA;
  let refuse: Owner | "all" | null = null;
  const holds: { owner: Owner; call: string; done: Promise<void> }[] = [];
  const calls: Call[] = [];
  const failing = new Set<string>();
  const browser = stubBrowser({
    person: () => person,
    ...(options.tab ? { tab: options.tab } : {}),
    ...(options.servers ? { servers: options.servers } : {}),
    webSession: { start: 200, refresh: 200, logOut: options.logOutFails ? 503 : 204 },
    ...(options.refreshDies ? { supabaseRefresh: 400 } : {}),
  });
  const other = browser.fetch.getMockImplementation();
  browser.fetch.mockImplementation(async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.endsWith("/config.json")) {
      return json(200, options.stayLoggedIn ? STAY_LOGGED_IN : CONFIGURED);
    }
    if (url.startsWith(API_URL)) return apiAnswer(url, init);
    if (!other) throw new Error("No fetch to fall back to");
    return other(input, init);
  });
  const apiAnswer = async (url: string, init: RequestInit | undefined) => {
    const owner = ownerOf(init);
    const call = `${(init?.method ?? "GET").toUpperCase()} ${new URL(url).pathname}`;
    calls.push({ owner, call });
    // Answered as it is when asked: a held answer is still the asker's.
    const refused = refuse === "all" || refuse === owner;
    await holds.find((one) => one.owner === owner && one.call === call)?.done;
    if (refused) return json(401, { error: { code: "unauthorized", message: "Sign in" } });
    if (failing.delete(call)) return json(503, { error: { code: "database_busy", message: "" } });
    // The delete ends every session of the person (B323), before the page hears of it.
    if (call === "POST /v1/me/delete") options.servers?.kill(owner);
    const [method = "", path = ""] = call.split(" ");
    return answerTo(owner, method, path, JSON.parse(String(init?.body ?? "{}")));
  };

  vi.resetModules();
  await import("./main");
  await vi.waitFor(() => expect(page()).not.toBeNull(), PAGE_MS);
  const auth = await import("./features/auth");
  const api = await import("./api");
  const { router } = await import("./router");
  const { authClient, refresher, sessionStore } = auth.getWebAuth();

  return {
    ...browser,
    auth,
    api,
    calls,
    refresher,
    sessionStore,
    /** Logs in on this tab as someone, also over a person still signed in. */
    async logInAs(owner: Owner, remember = false) {
      person = owner;
      await authClient.verifyCode(owner.phone, CODE, { remember });
      await vi.waitFor(() =>
        expect(sessionStore.state()).toMatchObject({ session: { userId: owner.userId } }),
      );
    },
    /** From now on this owner's call waits; the answer lands when the returned function runs. */
    hold(owner: Owner, call: string) {
      let release: () => void = () => undefined;
      const done = new Promise<void>((resolve) => {
        release = resolve;
      });
      holds.push({ owner, call, done });
      return () => release();
    },
    /** The next one of this call answers 503. */
    failOnce: (call: string) => void failing.add(call),
    /** From now on the API answers 401, to everyone or to one owner. */
    refuseToken(owner: Owner | "all" = "all") {
      refuse = owner;
    },
    /** Another tab logged this owner in remembered: the shared cookie is theirs. */
    cookieIs(owner: Owner) {
      person = owner;
    },
    goTo: (path: string) => router.navigate({ to: path }),
  };
}

const page = () => document.querySelector("[data-page]");
const words = (node: Element | null | undefined) =>
  node?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const shownText = () => words(document.body);
const buttonNamed = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find((one) => words(one) === name);
const field = (name: string) => document.querySelector<HTMLInputElement>(`input[name="${name}"]`);
const pageClients = () => made.clients as QueryClient[];

/** Every read kept by any query client this page made, as text ("" when none is left). */
const savedReads = () =>
  pageClients()
    .flatMap((client) => client.getQueryCache().getAll())
    .filter((query) => query.state.data !== undefined)
    .map((query) => JSON.stringify([query.queryKey, query.state.data]))
    .join("\n");

/** Longest wait for a page: this machine may run other suites too. */
const PAGE_MS = 5000;
const shows = (part: string) => vi.waitFor(() => expect(shownText()).toContain(part), PAGE_MS);
const atLogIn = () =>
  vi.waitFor(() => {
    expect(location.pathname).toBe("/log-in");
    expect(document.querySelector("form, input")).not.toBeNull();
  }, PAGE_MS);
const asked = (calls: Call[], owner: Owner, call: string) =>
  vi.waitFor(
    () => expect(calls.filter((one) => one.owner === owner).map((one) => one.call)).toContain(call),
    PAGE_MS,
  );
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Each text the page showed from now on, also for a moment. */
function watchText() {
  const seen = [shownText()];
  const observer = new MutationObserver(() => void seen.push(shownText()));
  observer.observe(document.body, { childList: true, characterData: true, subtree: true });
  return () => {
    seen.push(shownText());
    observer.disconnect();
    return seen.join("\n");
  };
}

async function press(name: string) {
  await vi.waitFor(() => expect(buttonNamed(name)?.disabled).toBe(false));
  buttonNamed(name)?.click();
}

/** Picks "Log out" in the shell's account menu, as a person does (B393). */
async function logOutFromShell() {
  const find = (selector: string) =>
    vi.waitFor(() => {
      const one = document.querySelector<HTMLElement>(selector);
      expect(one, `${selector} is on the page`).not.toBeNull();
      return one;
    });
  (await find('nav button[aria-label="Account menu"]'))?.click();
  const item = await find('[role="menu"] [role="menuitem"]');
  expect(words(item)).toBe("Log out");
  item?.click();
}

function type(input: HTMLInputElement | null, value: string) {
  if (!input) throw new Error("no field to type in");
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

/** Owner A signed in with their name, business and customers read. */
async function ownerAWithReads(options: OpenOptions = {}) {
  const tab = await openPage(options);
  // A log in before the page's first look at the cookie has its answer keeps the left-over flag up,
  // and then Log out waits for Supabase. A person types for longer than that look takes.
  if (options.servers) await tab.auth.getWebAuth().authClient.getSession();
  await tab.logInAs(ownerA, options.remember ?? options.stayLoggedIn);
  await shows(ownerA.login);
  await tab.goTo("/customers");
  await shows(ownerA.customer);
  expect(savedReads()).toContain(ownerA.customer);
  return tab;
}

function closePage() {
  for (const root of made.roots.splice(0) as Root[]) root.unmount();
  for (const client of made.clients.splice(0) as QueryClient[]) client.clear();
  document.body.replaceChildren();
}

function newDocument() {
  history.replaceState(null, "", "/");
  const root = document.createElement("div");
  root.id = "root";
  document.body.append(root);
}

beforeEach(() => {
  newDocument();
});

afterEach(() => {
  loginNames.clear();
  closePage();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("When the saved reads go", () => {
  it("Given a signed-in owner with saved reads, when `logOut()` runs (no button for them yet), then no saved read is left", async () => {
    const { auth } = await ownerAWithReads();

    // What a Log out button runs.
    await auth.logOut();
    await atLogIn();

    expect(savedReads()).toBe("");
  });

  it("Given a signed-in owner with saved reads, when the API answers 401 for their current token, then no saved read is left", async () => {
    const { goTo, refuseToken } = await ownerAWithReads();
    refuseToken();

    await goTo("/jobs");
    await atLogIn();

    expect(savedReads()).toBe("");
  });

  it("Given a signed-in owner with saved reads, when the auth client reports no session (log out in another tab), then no saved read is left", async () => {
    await ownerAWithReads();
    // What another tab sends when the person presses Log out there (B394).
    const otherTab = new BroadcastChannel(LOG_OUT_CHANNEL);

    otherTab.postMessage({ userId: ownerA.userId, pressedAt: Date.now() });
    await atLogIn();

    expect(savedReads()).toBe("");
  });

  it("Given a signed-in owner with saved reads, when the auth client reports no session (a dead refresh), then no saved read is left", async () => {
    const { refresher, tab } = await ownerAWithReads({ refreshDies: true });
    // supabase-js keeps a session whose access token still works, so this one is past its end.
    const saved = JSON.parse(tab.getItem(SESSION_KEY) ?? "{}") as Record<string, unknown>;
    tab.setItem(SESSION_KEY, JSON.stringify({ ...saved, expires_at: 1 }));

    await refresher.refreshSession();
    await atLogIn();

    expect(savedReads()).toBe("");
  });

  it("Given owner A with a page open, when the session becomes owner B's with no signed-out step between, then no saved read of A is left and the page is mounted again and reads as B", async () => {
    const { calls, logInAs, sessionStore } = await ownerAWithReads();
    const before = page();
    const states: string[] = [];
    sessionStore.subscribe(() => states.push(sessionStore.state().status));

    await logInAs(ownerB);
    await shows(ownerB.login);
    await shows(ownerB.customer);

    expect(states).not.toContain("signed_out");
    expect(page()).not.toBe(before);
    expect(savedReads()).not.toContain(ownerA.login);
    expect(savedReads()).not.toContain(ownerA.customer);
    expect(calls.at(-1)?.owner).toBe(ownerB);
    expect(shownText()).not.toContain(ownerA.login);
  });

  it("Given owner A remembered with a page open, when B logged in remembered in another tab and A's call answers 401, then the page is mounted again and reads as B", async () => {
    const { calls, cookieIs, goTo, refuseToken, sessionStore } = await ownerAWithReads({
      stayLoggedIn: true,
    });
    const before = page();
    const states: string[] = [];
    sessionStore.subscribe(() => states.push(sessionStore.state().status));
    cookieIs(ownerB);
    refuseToken(ownerA);

    await goTo("/jobs");
    await shows(ownerB.login);

    expect(states).not.toContain("signed_out");
    expect(page()).not.toBe(before);
    expect(savedReads()).not.toContain(ownerA.login);
    expect(savedReads()).not.toContain(ownerA.customer);
    expect(calls.at(-1)?.owner).toBe(ownerB);
    expect(shownText()).not.toContain(ownerA.login);
  });

  it("Given owner A logged out, when owner B logs in on the same tab, then the sidebar never shows A's name or business, also before B's reads answer", async () => {
    const { auth, hold, logInAs } = await ownerAWithReads();
    const answerLogin = hold(ownerB, "GET /v1/me/login");
    const answerBusinesses = hold(ownerB, "GET /v1/me/businesses");
    await auth.logOut();
    await atLogIn();
    const seen = watchText();

    await logInAs(ownerB);
    await vi.waitFor(() => expect(document.querySelector("nav")).not.toBeNull());
    await pause(50);
    answerLogin();
    answerBusinesses();
    await shows(ownerB.login);
    await shows(ownerB.businessName);

    const text = seen();
    expect(text).not.toContain(ownerA.login);
    expect(text).not.toContain(ownerA.businessName);
  });

  it("Given a signed-in owner, when their token is refreshed or the same person is reported again, then the saved reads stay and the page is not mounted again", async () => {
    const { logInAs, refresher, sessionStore } = await ownerAWithReads();
    const before = page();
    const token = await sessionStore.accessToken();

    const refreshed = await refresher.refreshSession();
    await logInAs(ownerA);
    await pause(50);

    expect(refreshed).toBe(true);
    expect(await sessionStore.accessToken()).not.toBe(token);
    expect(page()).toBe(before);
    expect(savedReads()).toContain(ownerA.login);
    expect(savedReads()).toContain(ownerA.customer);
  });

  it("Given a remembered session, when log out fails on the server, then the person stays signed in and the saved reads stay", async () => {
    const { auth, sessionStore } = await ownerAWithReads({ stayLoggedIn: true, logOutFails: true });
    const before = page();

    await expect(auth.logOut()).rejects.toThrow();
    await pause(50);

    expect(sessionStore.state()).toMatchObject({ session: { userId: ownerA.userId } });
    expect(page()).toBe(before);
    expect(savedReads()).toContain(ownerA.customer);
    expect(shownText()).toContain(ownerA.customer);
  });

  it("Given no one signed in, when a person logs in, then the page is not mounted again", async () => {
    const { logInAs } = await openPage();
    await atLogIn();
    const before = page();

    await logInAs(ownerA);
    await shows(ownerA.login);

    expect(page()).toBe(before);
  });
});

describe("Answers still on their way", () => {
  it("Given a read on its way, when the session ends before it answers, then the answer is not in the next person's saved reads", async () => {
    const { auth, calls, hold, logInAs } = await openPage();
    const answerA = hold(ownerA, "GET /v1/me/login");
    await logInAs(ownerA);
    await asked(calls, ownerA, "GET /v1/me/login");
    await auth.logOut();
    await atLogIn();
    await logInAs(ownerB);
    await shows(ownerB.businessName);

    answerA();
    await shows(ownerB.login);
    await pause(50);

    expect(savedReads()).toContain(ownerB.login);
    expect(savedReads()).not.toContain(ownerA.login);
    expect(shownText()).not.toContain(ownerA.login);
  });

  it("Given a write on its way that saves its answer (`setQueryData`), when the session ends before it answers, then nothing is saved for the next person", async () => {
    const { auth, calls, goTo, hold, logInAs } = await ownerAWithReads();
    const call = `PATCH /v1/businesses/${BUSINESS_1}`;
    const answerA = hold(ownerA, call);
    await goTo("/settings");
    await pressInName("Edit");
    await vi.waitFor(() => expect(nameField()).not.toBeNull());
    type(nameField(), "Alpha Renamed");
    await pressInName("Save");
    await asked(calls, ownerA, call);
    await auth.logOut();
    await atLogIn();
    await logInAs(ownerB);
    await shows(ownerB.login);

    answerA();
    await pause(50);

    expect(savedReads()).toContain(ownerB.login);
    expect(savedReads()).not.toContain("Alpha Renamed");
  });

  it("Given a read that failed and waits to try again, when the session ends, then it is not sent again", async () => {
    const { auth } = await ownerAWithReads();
    const read = vi.fn(async () => {
      throw new Error("network down");
    });
    const client = pageClients().find((one) => one.getQueryData(["shell", "login"]) !== undefined);
    void client?.prefetchQuery({ queryKey: ["probe"], queryFn: read, retry: 3, retryDelay: 200 });
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(1));

    await auth.logOut();
    await atLogIn();
    await pause(500);

    expect(read).toHaveBeenCalledTimes(1);
  });
});

/** The Name row of Settings, Business (B474): a group named by its title. */
const nameRow = () =>
  [...document.querySelectorAll<HTMLElement>('[role="group"]')].find((one) => {
    const title = document.getElementById(one.getAttribute("aria-labelledby") ?? "");
    return (title ? words(title) : one.getAttribute("aria-label")) === "Name";
  });
const nameField = () => nameRow()?.querySelector("input") ?? null;

async function pressInName(name: string) {
  const find = () =>
    [...(nameRow()?.querySelectorAll("button") ?? [])].find((one) => words(one) === name);
  await vi.waitFor(() => expect(find()?.disabled).toBe(false), PAGE_MS);
  find()?.click();
}

const draftKeys = (tab: Tab) =>
  Array.from({ length: tab.length }, (_, index) => tab.key(index) ?? "").filter((key) =>
    key.startsWith("jovi.newJob."),
  );

/** Types a customer's phone in New job, on an owner page that is open. */
async function typeDraft(tab: Tab) {
  await press("New job");
  await vi.waitFor(() => expect(field("phone")).not.toBeNull());
  type(field("phone"), "7185550142");
  await vi.waitFor(() => expect(draftKeys(tab)).toHaveLength(1));
}

/** Owner A with a customer's phone typed in New job. */
async function typedDraft(options: OpenOptions = {}) {
  const page = await ownerAWithReads(options);
  await typeDraft(page.tab);
  return page;
}

describe("New job draft", () => {
  it("Given a saved New job draft, when the session ends, then every New job draft is gone from the tab and other tab values stay", async () => {
    const { auth, tab } = await typedDraft();
    tab.setItem(`jovi.newJob.${ownerA.userId}.${BUSINESS_2}`, "{}");
    tab.setItem("other.value", "kept");

    await auth.logOut();
    await atLogIn();

    expect(draftKeys(tab)).toEqual([]);
    expect(tab.getItem("other.value")).toBe("kept");
  });

  it("Given a saved draft, when the same signed-in person reloads the page or their token is refreshed, then the draft comes back", async () => {
    const { refresher, tab } = await typedDraft();

    await refresher.refreshSession();
    closePage();
    newDocument();
    await openPage({ tab });
    await shows(ownerA.login);
    await press("New job");
    await vi.waitFor(() => expect(field("phone")).not.toBeNull());

    expect(field("phone")?.value).toContain("718-555-0142");
  });

  // Spec: agent-os/specs/2026-12-22-2004-web-session-order (Two tabs, row 21)
  it.each(["logs in", "refreshes", "logs out"])(
    "Given owner A in a box-off tab with a New job draft and an open form, when B %s in another tab, then this tab still shows A with the draft and the form, also after a reload",
    async (event) => {
      const servers = createSessionServers([ownerA, ownerB], CODE);
      const options = { servers, stayLoggedIn: true, remember: false };
      const { sessionStore, tab } = await typedDraft(options);
      const before = page();
      const form = field("phone");
      const ofB = servers.logIn(ownerB);

      // All that B's tab sends: supabase-js's own message, and the log out one.
      const session = {
        access_token: ofB.accessToken,
        refresh_token: ofB.refreshToken,
        expires_at: Date.parse(ofB.expiresAt) / 1000,
        user: { id: ownerB.userId },
      };
      const sent = {
        "logs in": { event: "SIGNED_IN", session },
        refreshes: { event: "TOKEN_REFRESHED", session },
        "logs out": { event: "SIGNED_OUT", session: null },
      }[event];
      new BroadcastChannel(SESSION_KEY).postMessage(sent);
      if (event === "logs out") {
        const message = { userId: ownerB.userId, pressedAt: Date.now() };
        new BroadcastChannel(LOG_OUT_CHANNEL).postMessage(message);
      }
      await pause(100);

      expect(sessionStore.state()).toMatchObject({ session: { userId: ownerA.userId } });
      expect(page()).toBe(before);
      expect(form?.isConnected).toBe(true);
      expect(form?.value).toContain("718-555-0142");
      expect(draftKeys(tab)).toHaveLength(1);
      closePage();
      newDocument();
      await openPage({ ...options, tab });
      await shows(ownerA.login);
      await press("New job");
      await vi.waitFor(() => expect(field("phone")?.value).toContain("718-555-0142"));
    },
  );
});

describe("Permissions", () => {
  it("Given owner A of business 1 logged out, when owner B of business 2 only logs in on the same tab, then no page shows a customer, job or amount of business 1", async () => {
    const { auth, goTo, logInAs } = await ownerAWithReads();
    await goTo("/jobs");
    await shows("$181.23");
    await auth.logOut();
    await atLogIn();
    const seen = watchText();

    await logInAs(ownerB);
    await shows(ownerB.login);
    for (const path of ["/customers", "/jobs"]) {
      await goTo(path);
      await shows(ownerB.customer);
    }
    await goTo("/");
    await pause(50);

    const text = seen();
    expect(text).toContain("$294.56");
    for (const ofA of [ownerA.customer, ownerA.street, "$181.23", ownerA.businessName]) {
      expect(text).not.toContain(ofA);
    }
    expect(savedReads()).not.toContain(BUSINESS_1);
  });
});

// Spec: agent-os/specs/2026-12-22-2002-shell-log-out-small-window (the lines that need the real app).
describe("Log out from the shell (B393)", () => {
  it('Given a signed-in owner in the real app, when "Log out" is picked, then the log in page shows and the shell is gone', async () => {
    const { sessionStore } = await ownerAWithReads();

    await logOutFromShell();
    await atLogIn();

    expect(sessionStore.state().status).toBe("signed_out");
    expect(document.querySelector("nav")).toBeNull();
    expect(buttonNamed("New job")).toBeUndefined();
  });

  it("Given person A logs out from the shell and person B logs in on the tab, then the footer never shows A's name or email", async () => {
    const { hold, logInAs } = await ownerAWithReads();
    const answerLogin = hold(ownerB, "GET /v1/me/login");
    await logOutFromShell();
    await atLogIn();
    const seen = watchText();

    await logInAs(ownerB);
    await vi.waitFor(() => expect(document.querySelector("nav")).not.toBeNull());
    await pause(50);
    answerLogin();
    await shows(`${ownerB.login}@example.com`);

    // The email starts with the login name, so this covers both.
    expect(seen()).not.toContain(ownerA.login);
  });
});

// Spec: agent-os/specs/2026-12-22-2004-web-session-order. What the person sees; every order of
// events is in features/auth/session-owner.test.ts.
describe("Late answers touch only their session (B394, B396)", () => {
  /** The page as it is now and after a reload is B's, with nothing of A's. */
  async function expectB(options: OpenOptions) {
    const check = async () => {
      await shows(ownerB.login);
      await shows(ownerB.businessName);
      expect(location.pathname).not.toBe("/log-in");
      expect(shownText()).not.toContain(ownerA.login);
    };
    await pause(100);
    await check();
    closePage();
    newDocument();
    await openPage(options);
    await check();
  }

  it("Given owner A signed in with the box off, when A logs out and owner B logs in before Supabase's log out answers, then the page is B's, also after a reload [R682 a]", async () => {
    const servers = createSessionServers([ownerA, ownerB], CODE);
    const options = { servers, stayLoggedIn: true, remember: false };
    const { logInAs, tab } = await ownerAWithReads(options);
    const release = servers.hold("supabase log out");
    await logOutFromShell();
    await atLogIn();
    await logInAs(ownerB);

    release();

    await expectB({ ...options, tab });
  });

  it("Given owner A remembered, when A presses Log out twice and B logs in after the first answer, then log out was called once and the page is B's, also after a reload [R682 b]", async () => {
    const servers = createSessionServers([ownerA, ownerB], CODE);
    const options = { servers, stayLoggedIn: true };
    const { logInAs, tab } = await ownerAWithReads(options);
    const releases = [servers.hold("log-out"), servers.hold("log-out")];
    await logOutFromShell();
    await logOutFromShell();
    releases[0]?.();
    await atLogIn();
    await logInAs(ownerB, true);

    releases[1]?.();

    await pause(100);
    expect(servers.calls("log-out")).toHaveLength(1);
    await expectB({ ...options, tab });
  });

  it("Given owner A's log out is on its way, when a 401 ends A's session, B logs in and then the log out answers, then the page is B's, also after a reload [R682 c]", async () => {
    const servers = createSessionServers([ownerA, ownerB], CODE);
    const options = { servers, stayLoggedIn: true };
    const { goTo, logInAs, refuseToken, tab } = await ownerAWithReads(options);
    const release = servers.hold("log-out");
    await logOutFromShell();
    servers.kill(ownerA);
    refuseToken(ownerA);
    await goTo("/jobs");
    await atLogIn();
    await logInAs(ownerB, true);

    release();

    await pause(100);
    expect(servers.calls("log-out")).toHaveLength(1);
    await expectB({ ...options, tab });
  });

  it("Given a tab-only session with the left-over flag, when log out can't reach the API, then the person stays signed in and the retry line shows", async () => {
    const servers = createSessionServers([ownerA, ownerB], CODE);
    // The cookie was set but the answer was lost: the browser may still remember A.
    servers.fail("start", "lost");
    const { sessionStore } = await ownerAWithReads({ servers, stayLoggedIn: true });
    servers.fail("log-out", "network");

    await logOutFromShell();

    await shows(t("logOut.failed"));
    expect(sessionStore.state()).toMatchObject({ session: { userId: ownerA.userId } });
    expect(shownText()).toContain(ownerA.customer);
  });
});

// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (Log out after, Permissions). What the
// dialog says is in features/settings/pages/account-page.dom.test.tsx.
describe("Delete my account (B324)", () => {
  const DELETE_CALL = "POST /v1/me/delete";
  const dialog = () => document.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"]');
  const dialogField = () => dialog()?.querySelector("input") ?? null;
  /** Presses the first button there that starts with these words. */
  async function pressIn(scope: () => ParentNode | null, name: string) {
    const find = () =>
      [...(scope()?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find((one) =>
        words(one).startsWith(name),
      );
    await vi.waitFor(() => expect(find()?.disabled, name).toBe(false), PAGE_MS);
    find()?.click();
  }

  /** From Settings, My account to the last press: the delete is on its way. */
  async function deleteFromSettings(tab: Awaited<ReturnType<typeof openPage>>) {
    await tab.goTo("/settings/account");
    await pressIn(() => document.querySelector("main") ?? document, "Delete my account");
    await vi.waitFor(() => expect(dialogField()).not.toBeNull(), PAGE_MS);
    type(dialogField(), "DELETE");
    await pressIn(dialog, "Delete my account");
    await vi.waitFor(() => expect(words(dialog())).toContain("Sent to"), PAGE_MS);
    type(dialogField(), CODE);
    await pressIn(dialog, "Delete my account");
    await asked(tab.calls, ownerA, DELETE_CALL);
  }

  it.each([
    ["with the box off", false],
    ["remembered", true],
  ])(
    "Given Avi signed in with the box off or remembered (%s), when the delete answers 200, then log in shows, also after a reload, and his saved reads and New job draft are gone",
    async (_, remember) => {
      const servers = createSessionServers([ownerA, ownerB], CODE);
      const options = { servers, stayLoggedIn: true, remember };
      const page = await ownerAWithReads(options);
      page.tab.setItem(`jovi.newJob.${ownerA.userId}.${BUSINESS_1}`, "{}");

      await deleteFromSettings(page);
      await atLogIn();
      const reads = savedReads();
      const drafts = draftKeys(page.tab);
      closePage();
      newDocument();
      await openPage({ ...options, tab: page.tab });
      await atLogIn();

      expect(reads).toBe("");
      expect(drafts).toEqual([]);
      expect(shownText()).not.toContain(ownerA.login);
    },
  );

  it.each([
    ["session not found", false, "supabase log out"],
    ["session_invalid", true, "log-out"],
  ] as const)(
    'Given the API ended the session already (%s), when log out runs, then "session not found" and `session_invalid` count as logged out',
    async (_, remember, route) => {
      const servers = createSessionServers([ownerA, ownerB], CODE);
      const page = await ownerAWithReads({ servers, stayLoggedIn: true, remember });
      const seen = watchText();

      await deleteFromSettings(page);
      await atLogIn();

      expect(servers.alive(ownerA)).toEqual([]);
      expect(servers.calls(route)).toHaveLength(1);
      expect(page.sessionStore.state().status).toBe("signed_out");
      expect(seen()).not.toMatch(/couldn't log you out/i);
    },
  );

  const HELD = "/settings/account";
  /** The browser's own back button, and the time the router needs to answer it. */
  async function goBack() {
    history.back();
    await pause(100);
  }

  it("Given the delete is on its way, when the person goes back in the browser, then the dialog stays open until the answer, and log in shows after it", async () => {
    const servers = createSessionServers([ownerA, ownerB], CODE);
    const page = await ownerAWithReads({ servers, stayLoggedIn: true, remember: true });
    const release = page.hold(ownerA, DELETE_CALL);
    await deleteFromSettings(page);
    const open = dialog();

    await goBack();
    await goBack();
    const held = { path: location.pathname, isSame: open !== null && dialog() === open };
    release();
    await atLogIn();

    expect(held).toEqual({ path: HELD, isSame: true });
    expect(page.calls.filter((one) => one.call === DELETE_CALL)).toHaveLength(1);
    expect(dialog()).toBeNull();
  });

  it("Given we don't know yet if the delete worked, when the person goes back, then the dialog stays; after Cancel, back works", async () => {
    const page = await ownerAWithReads();
    page.failOnce(DELETE_CALL);
    await deleteFromSettings(page);
    await vi.waitFor(() => expect(words(dialog())).toContain("We don't know yet"), PAGE_MS);

    await goBack();
    const held = { path: location.pathname, text: words(dialog()) };
    await pressIn(dialog, "Cancel");
    await vi.waitFor(() => expect(dialog()).toBeNull());
    await goBack();

    expect(held.path).toBe(HELD);
    expect(held.text).toContain("We don't know yet");
    expect(location.pathname).toBe("/customers");
    await shows(ownerA.customer);
  });

  it("Given log out failed after the 200, when the person goes back, then only Try again shows, and Try again still gets them to log in", async () => {
    const servers = createSessionServers([ownerA, ownerB], CODE);
    const page = await ownerAWithReads({ servers, stayLoggedIn: true, remember: true });
    servers.fail("log-out", 503);
    await deleteFromSettings(page);
    await vi.waitFor(() => expect(words(dialog())).toContain("couldn't log you out"), PAGE_MS);

    await goBack();
    const held = { path: location.pathname, text: words(dialog()) };
    servers.fail("log-out", "none");
    await pressIn(dialog, "Try again");
    await atLogIn();

    expect(held.path).toBe(HELD);
    expect(held.text).toContain("Your account is deleted");
    expect(dialog()).toBeNull();
  });

  it("Given no delete was sent, when the person goes back, then the page changes as always", async () => {
    const page = await ownerAWithReads();
    await page.goTo(HELD);
    await pressIn(() => document.querySelector("main") ?? document, "Delete my account");
    await vi.waitFor(() => expect(dialogField()).not.toBeNull(), PAGE_MS);

    await goBack();

    expect(location.pathname).toBe("/customers");
    expect(dialog()).toBeNull();
  });

  it("Given Avi's delete is on its way, when his session ends, Bo logs in and then the 200 lands, then Bo stays signed in", async () => {
    const servers = createSessionServers([ownerA, ownerB], CODE);
    const page = await ownerAWithReads({ servers, stayLoggedIn: true, remember: true });
    const release = page.hold(ownerA, DELETE_CALL);
    await deleteFromSettings(page);
    await page.auth.logOut();
    await atLogIn();
    await page.logInAs(ownerB, true);
    await shows(ownerB.login);
    const logOuts = servers.calls("log-out").length;

    release();
    await pause(100);

    expect(page.sessionStore.state()).toMatchObject({ session: { userId: ownerB.userId } });
    expect(servers.calls("log-out")).toHaveLength(logOuts);
    expect(servers.alive(ownerB)).toHaveLength(1);
    expect(dialog()).toBeNull();
    expect(shownText()).toContain(ownerB.login);
  });

  it(`Given Dani logs in on the web, then she still sees "Use the ${PRODUCT_NAME} phone app"`, async () => {
    const dani: Owner = { ...ownerB, businesses: { [BUSINESS_2]: ["job.create"] } };
    const page = await openPage();
    await page.logInAs(dani);

    await page.goTo("/settings/account");

    await shows(`Use the ${PRODUCT_NAME} phone app`);
    expect(shownText()).not.toContain("Delete my account");
  });
});

// Spec: agent-os/specs/2026-12-22-2303-web-session-follow-ups. Every order of events is in
// features/auth/session-owner.test.ts.
describe("Web session follow-ups (B442)", () => {
  const MINUTE = 60 * 1000;
  const stored = (tab: Tab) =>
    Array.from({ length: tab.length }, (_, index) => tab.getItem(tab.key(index) ?? "")).join("\n");

  async function reload(options: OpenOptions) {
    closePage();
    newDocument();
    return openPage(options);
  }

  it("Given that second tab with a New job draft of A, when A logs out in the first, then the draft is gone from the second [B390, row 35]", async () => {
    const realNow = Date.now.bind(Date);
    let ahead = 0;
    vi.spyOn(Date, "now").mockImplementation(() => realNow() + ahead);
    const servers = createSessionServers([ownerA, ownerB], CODE);
    const options = { servers, stayLoggedIn: true, remember: false };
    const { tab } = await typedDraft(options);
    // The token is past its end and Supabase is down. supabase-js tries again for 30 s: each look
    // moves the clock on, so that is over soon.
    closePage();
    newDocument();
    ahead += 120 * MINUTE;
    servers.fail("supabase refresh", 503);
    await openPage({ ...options, tab });
    await vi.waitFor(() => {
      ahead += MINUTE;
      expect(location.pathname).toBe("/log-in");
    }, PAGE_MS);
    await atLogIn();
    await pause(50);
    expect(stored(tab)).toContain("refresh-token-");
    expect(draftKeys(tab)).toHaveLength(1);

    // What the first tab sends when A presses Log out there.
    const message = { userId: ownerA.userId, pressedAt: Date.now() };
    new BroadcastChannel(LOG_OUT_CHANNEL).postMessage(message);

    await vi.waitFor(() => expect(draftKeys(tab)).toEqual([]));
  });

  /**
   * Owner A on the tab only with the left-over flag up, a customer read and a draft typed. The
   * browser still remembers an older log in of A that could not be opened.
   */
  async function ownerAWithFlag() {
    const servers = createSessionServers([ownerA, ownerB], CODE);
    const options = { servers, stayLoggedIn: true };
    const { tab } = await ownerAWithReads(options);
    servers.fail("refresh", 503);
    const opened = await reload({ ...options, tab });
    await atLogIn();
    servers.fail("refresh", "none");
    await opened.logInAs(ownerA, false);
    await opened.goTo("/customers");
    await shows(ownerA.customer);
    await typeDraft(tab);
    return { ...opened, servers, options: { ...options, tab } };
  }
  type Opened = Awaited<ReturnType<typeof ownerAWithFlag>>;

  const answer401 = async ({ api, refuseToken }: Pick<Opened, "api" | "refuseToken">) => {
    refuseToken(ownerA);
    await api.getApi().call(getHealth, {});
  };
  const ENDS = {
    "a 401 lands": answer401,
    "Supabase refuses the tab's refresh": async ({ refresher, servers }: Opened) => {
      servers.kill(ownerA);
      // supabase-js keeps a refused session until its access token is past its end.
      const realNow = Date.now.bind(Date);
      vi.spyOn(Date, "now").mockImplementation(() => realNow() + 120 * MINUTE);
      await refresher.refreshSession();
    },
  };

  /** The small card in place of the app: nothing of A on the page or in the tab. */
  const onCard = (tab: Tab) =>
    vi.waitFor(() => {
      expect(buttonNamed(t("usePhoneApp.logOut")), "the card's button").toBeDefined();
      expect(page(), "the app is not mounted").toBeNull();
      expect(shownText()).not.toContain(ownerA.customer);
      expect(shownText()).not.toContain(ownerA.login);
      expect(savedReads()).toBe("");
      expect(draftKeys(tab)).toEqual([]);
      expect(stored(tab)).not.toContain("refresh-token-");
      expect(stored(tab)).not.toContain("access_token");
    }, PAGE_MS);
  const showsRetry = () =>
    vi.waitFor(() => {
      expect(words(document.querySelector('[role="alert"]'))).toContain(t("logOut.failed"));
      expect(shownText()).toContain(t("logOut.failedBody"));
      expect(buttonNamed(t("usePhoneApp.logOut"))?.disabled).toBe(false);
    }, PAGE_MS);

  /** Log out is pressed, the session dies before or after the log out fails, the card shows. */
  async function reachCard(when: string, event: keyof typeof ENDS) {
    const opened = await ownerAWithFlag();
    const { auth, options, servers } = opened;
    servers.fail("log-out", 503);
    const release = when === "is on its way" ? servers.hold("log-out") : () => undefined;
    const pressed = auth.logOut().catch(() => undefined);
    if (when === "failed") await pressed;
    else await vi.waitFor(() => expect(servers.calls("log-out")).toHaveLength(1));

    await ENDS[event](opened);

    await onCard(options.tab);
    if (when === "is on its way") {
      expect(buttonNamed(t("usePhoneApp.logOut"))?.disabled, "while it is out").toBe(true);
      expect(shownText()).not.toContain(t("logOut.failed"));
    }
    release();
    await pressed;
    await showsRetry();
    await onCard(options.tab);
    return opened;
  }

  it.each([
    { when: "is on its way", event: "a 401 lands" },
    { when: "is on its way", event: "Supabase refuses the tab's refresh" },
    { when: "failed", event: "a 401 lands" },
    { when: "failed", event: "Supabase refuses the tab's refresh" },
  ] as const)(
    "Given a session pressed with the flag whose log out $when, when $event, then no saved read, New job draft or mounted page of the person is left, no token is stored in the tab, and once the log out has failed the retry line and the Log out button show [B442, B390, PS security, SR 1, rows 43, 45, 46]",
    async ({ when, event }) => {
      await reachCard(when, event);
    },
  );

  it.each([
    { row: 43, when: "is on its way", event: "a 401 lands" },
    { row: 45, when: "failed", event: "a 401 lands" },
    { row: 46, when: "failed", event: "Supabase refuses the tab's refresh" },
  ] as const)(
    "Given that small card, when Log out is pressed and it works, then the log in page shows, also after a reload; when it fails again, then the card stays [B442, B118, row $row]",
    async ({ when, event }) => {
      const { options, servers } = await reachCard(when, event);

      await press(t("usePhoneApp.logOut"));
      await vi.waitFor(() => expect(servers.calls("log-out")).toHaveLength(2));
      await showsRetry();
      await onCard(options.tab);
      servers.fail("log-out", "none");
      await press(t("usePhoneApp.logOut"));

      await atLogIn();
      expect(buttonNamed(t("usePhoneApp.logOut"))).toBeUndefined();
      await reload(options);
      await atLogIn();
    },
  );

  it("Given a tab whose log out failed and then worked, when the person logs in again with the box off and a 401 lands, then the log in page shows, with no retry line [B118, row 50]", async () => {
    const opened = await ownerAWithFlag();
    const { auth, logInAs, servers } = opened;
    servers.fail("log-out", 503);
    await expect(auth.logOut()).rejects.toThrow();
    servers.fail("log-out", "none");
    await auth.logOut();
    await atLogIn();
    await logInAs(ownerA, false);
    await shows(ownerA.login);

    await answer401(opened);

    await atLogIn();
    await pause(50);
    expect(shownText()).not.toContain(t("logOut.failed"));
    expect(buttonNamed(t("usePhoneApp.logOut"))).toBeUndefined();
  });

  it("Given a session pressed with the flag whose log out failed and no 401, when the page is reloaded and then a 401 lands, then the small card shows [B442, row 53]", async () => {
    const { auth, options, servers } = await ownerAWithFlag();
    servers.fail("log-out", 503);
    await expect(auth.logOut()).rejects.toThrow();
    const reloaded = await reload(options);
    await shows(ownerA.login);

    await answer401(reloaded);

    await onCard(options.tab);
    await showsRetry();
  });
});

// Spec: agent-os/specs/2026-12-23-0042-login-person-name (Permissions)
describe("The person's name (B483)", () => {
  it("Given another person logs in on the same browser, then the first person's name shows nowhere", async () => {
    loginNames.set(ownerA.userId, "Avi Cohen").set(ownerB.userId, "Bea Stone");
    const { auth, hold, logInAs } = await ownerAWithReads();
    await shows("Avi Cohen");
    const answerLogin = hold(ownerB, "GET /v1/me/login");
    await auth.logOut();
    await atLogIn();
    const seen = watchText();

    await logInAs(ownerB);
    await vi.waitFor(() => expect(document.querySelector("nav")).not.toBeNull());
    await pause(50);
    answerLogin();
    await shows("Bea Stone");

    expect(seen()).not.toContain("Avi");
    expect(savedReads()).not.toContain("Avi Cohen");
  });
});
