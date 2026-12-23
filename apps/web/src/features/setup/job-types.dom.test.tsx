// B285 acceptance: business setup step 2, job types and typical price ranges, in a real DOM on the
// real router (root AuthGate, shell layout) with the real Supabase adapter and the web API client
// on a stubbed fetch (no network).
// Spec: agent-os/specs/2026-12-19-1130-web-setup-job-types
// Design: design/web/new-business-setup-team-and-roles/setup-job-types-and-prices-step-2.png
// Assumed markup: the page title is the <h1> inside <main>; the table has the column headers in
// <th>; each job type is one <tbody><tr> with three inputs in order: name, min price, max price.
// A row's line is a role="alert" inside the row or the note an input's aria-describedby points
// to (as TextField does); page lines are role="alert" outside the table.
import { readFileSync } from "node:fs";
import { getStartedStepKeys, MAX_QUOTED_PRICE_CENTS, type PhoneE164 } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  type ApiAnswer,
  CODE,
  CONFIGURED,
  loadPage,
  OWNER,
  OWNER_ACTIONS,
  stubBrowser,
} from "../../../test/auth.fake";
import { en } from "../../i18n/en";
// The first load of the whole router builds every page. Load it here, before a test's 5 s starts
// (B362); each test still gets its own fresh copy from loadPage.
import "../../router";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LOGIN_PHONE = "+15552140198" as PhoneE164;
const API_URL = "https://api.example.com";
const PATH = "/setup/job-types";
const CONFIRM_PATH = "/v1/get-started/confirm-setup";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const RETRY = /try again/i;
const TAKEN = "Another job type has this name.";
const LOCKOUT = "0193b6a0-7c00-7000-8000-0000000001c3";
const CAR = "0193b6a0-7c00-7000-8000-0000000001a1";
const SAFE = "0193b6a0-7c00-7000-8000-0000000001b2";
const NEW_ID = "0193b6a0-7c00-7000-8000-0000000001d4";

interface JobTypeRow {
  id: string;
  key: string;
  name: string;
  icon: string;
  durationMinutes: number;
  priceMinCents: number | null;
  priceMaxCents: number | null;
  fields: unknown[];
}

const jobType = (
  id: string,
  name: string,
  priceMinCents: number | null = null,
  priceMaxCents: number | null = null,
): JobTypeRow => ({
  id,
  key: name.toLowerCase().replace(/\W+/g, "_"),
  name,
  icon: "key",
  durationMinutes: 45,
  priceMinCents,
  priceMaxCents,
  fields: [],
});

/** The business's live job types in the order the API answers them (not by id). */
const LIVE = [
  jobType(LOCKOUT, "House lockout"),
  jobType(CAR, "Car lockout"),
  jobType(SAFE, "Safe opening", 9500, 15000),
];

/** "hold": the call never answers. A list: answered with those job types. */
type ListAnswer = ApiAnswer | "hold" | JobTypeRow[];
/** `{ newId }`: the edit answers a new job type (jobs use the old one). */
type EditAnswer = ApiAnswer | { newId: string };

interface JobTypeAnswers {
  /** GET /v1/job-types, one per call (the last repeats). Default LIVE. */
  list?: ListAnswer[];
  /** PATCH /v1/job-types/{id}, one per call (the last repeats). Default 200 with the change. */
  edit?: EditAnswer | EditAnswer[];
  /** POST /v1/job-types, one per call (the last repeats). Default 201. */
  add?: ApiAnswer | ApiAnswer[];
  /** POST /v1/get-started/confirm-setup (B488). Default 200, the first step done. */
  confirm?: ApiAnswer | "never";
  /** Writes wait for this before they answer. */
  holdWrites?: () => Promise<void>;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function nth<T>(list: T | T[] | undefined, index: number): T | undefined {
  if (list === undefined) return undefined;
  const all = [list].flat() as T[];
  return all[Math.min(index, all.length - 1)];
}

/** A listed failure as a Response (or a thrown fetch), else null for the good answer. */
function failure(given: unknown): Response | null {
  if (given === "network") throw new TypeError("fetch failed");
  if (given && typeof given === "object" && "status" in given) {
    const { status, code, details } = given as Exclude<ApiAnswer, "network">;
    if (status >= 300) {
      return json(status, {
        error: { code: code ?? "failed", message: "No", ...(details ? { details } : {}) },
      });
    }
  }
  return null;
}

const newIdOf = (given: EditAnswer | undefined) =>
  given && typeof given === "object" && "newId" in given ? given.newId : null;

/** A request as the job type fake reads it. */
interface Sent {
  method: string;
  path: string;
  body: Record<string, unknown>;
}

/**
 * The jobs module's job type routes (B112) on top of the auth fake's fetch: list, edit, add. B300:
 * the owner's percents read (none set) and the business split (35), so the column loads.
 * Every other call goes to the auth fake.
 */
function stubJobTypes(fetch: ReturnType<typeof stubBrowser>["fetch"], answers: JobTypeAnswers) {
  const other = fetch.getMockImplementation();
  const stored = new Map(LIVE.map((each) => [each.id, { ...each }]));
  const count = { list: 0, edit: 0, add: 0 };

  const list = () => {
    const given = nth(answers.list, count.list) ?? LIVE;
    count.list += 1;
    if (given === "hold") return new Promise<Response>(() => undefined);
    if (Array.isArray(given)) return json(200, { jobTypes: given });
    return failure(given) ?? json(200, { jobTypes: LIVE });
  };

  const edit = async (id: string, body: Record<string, unknown>) => {
    await answers.holdWrites?.();
    const given = nth(answers.edit, count.edit);
    count.edit += 1;
    const failed = failure(given);
    if (failed) return failed;
    const { businessId: _business, ...changes } = body;
    const next = {
      ...(stored.get(id) ?? jobType(id, "Job")),
      ...changes,
      id: newIdOf(given) ?? id,
    } as JobTypeRow;
    stored.set(next.id, next);
    return json(200, { jobType: next });
  };

  const add = async (body: Record<string, unknown>) => {
    await answers.holdWrites?.();
    const given = nth(answers.add, count.add);
    count.add += 1;
    const failed = failure(given);
    if (failed) return failed;
    const { businessId: _business, ...fields } = body;
    return json(201, { jobType: { ...jobType(crypto.randomUUID(), "Job"), ...fields } });
  };

  const confirm = async () => {
    if (answers.confirm === "never") return new Promise<Response>(() => undefined);
    const failed = failure(answers.confirm);
    if (failed) return failed;
    return json(200, {
      steps: getStartedStepKeys.map((key) => ({ key, done: key === "job_types_and_split" })),
      doneCount: 1,
      allDone: false,
      hidden: false,
      show: true,
    });
  };

  const percents = () =>
    json(200, {
      percents: [...stored.values()].map((each) => ({
        jobTypeId: each.id,
        name: each.name,
        techPercent: null,
      })),
    });

  const split = (path: string) => {
    const match = /^\/v1\/businesses\/([^/]+)\/split$/.exec(path);
    return match ? json(200, { split: { businessId: match[1], defaultTechPercent: 35 } }) : null;
  };

  const reads = (path: string) => (path === "/v1/job-types/percents" ? percents() : split(path));

  const route = ({ method, path, body }: Sent): Promise<Response> | Response | null => {
    if (method === "GET" && path === "/v1/job-types") return list();
    if (method === "GET") return reads(path);
    if (method === "POST" && path === "/v1/job-types") return add(body);
    if (method === "POST" && path === CONFIRM_PATH) return confirm();
    const editMatch = /^\/v1\/job-types\/([^/]+)$/.exec(path);
    if (method === "PATCH" && editMatch) return edit(editMatch[1] ?? "", body);
    return null;
  };

  fetch.mockImplementation(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input), "http://x");
    const answer = String(url).startsWith(API_URL)
      ? route({
          method: (init?.method ?? "GET").toUpperCase(),
          path: url.pathname,
          body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
        })
      : null;
    if (answer) return answer;
    if (!other) throw new Error("No fetch to fall back to");
    return other(input, init);
  });
}

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const words = (one: Element | null | undefined) =>
  one?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const buttons = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
const button = (label: string) => buttons().find((each) => words(each) === label);
const addButton = () => buttons().find((each) => words(each).includes("Add a job type"));
const rows = () => [...host.querySelectorAll<HTMLTableRowElement>("tbody tr")];
const inputs = (row: number) => [...(rows()[row]?.querySelectorAll("input") ?? [])];
const values = () => rows().map((_, index) => inputs(index).map((each) => each.value));

/** The row's line: alerts in it and the notes its inputs point to. */
function rowLine(row: number): string {
  const tr = rows()[row];
  if (!tr) return "";
  const alerts = [...tr.querySelectorAll('[role="alert"]')].map(words);
  const notes = [...tr.querySelectorAll("input[aria-describedby]")].map((input) =>
    words(document.getElementById(input.getAttribute("aria-describedby") ?? "")),
  );
  return [...alerts, ...notes].filter((each) => each !== "").join(" ");
}

/** Page lines: alerts outside the table. */
const pageLines = () =>
  [...host.querySelectorAll('[role="alert"]')]
    .filter((each) => !each.closest("table"))
    .map(words)
    .join(" ");

/** Typed dollars back to cents ("$95.00", "95" -> 9500), blank -> null. */
function centsOf(typed: string): number | null {
  const compact = typed.replace(/[$,\s]/g, "");
  return compact === "" ? null : Math.round(Number(compact) * 100);
}

async function fillRow(row: number, cell: 0 | 1 | 2, value: string) {
  const input = inputs(row)[cell];
  if (!input) throw new Error(`No input ${cell} in row ${row}`);
  await act(async () => type(input, value));
}

async function press(target: HTMLButtonElement | undefined, name: string) {
  if (!target) throw new Error(`No "${name}" button on the page`);
  await act(async () => {
    if (target.type === "submit" && target.form) target.form.requestSubmit(target);
    else target.click();
  });
}

const pressContinue = () => press(button("Continue"), "Continue");
const pressAdd = () => press(addButton(), "+ Add a job type");

interface OpenOptions {
  /** The token's businesses. Default: business A with the owner's actions. */
  businesses?: Record<string, readonly string[]>;
  jobTypes?: JobTypeAnswers;
  /** Where the router starts. Default the step 2 path. */
  at?: string;
}

/** Signed in, on the real router (root gate, shell) at the step 2 path. */
async function open(options: OpenOptions = {}) {
  const browser = stubBrowser({
    businesses: (options.businesses ?? { [A]: OWNER_ACTIONS }) as never,
  });
  stubJobTypes(browser.fetch, options.jobTypes ?? {});
  const { auth } = await loadPage(CONFIGURED);
  const { authClient, sessionStore } = auth.getWebAuth();
  await act(async () => {
    await sessionStore.start();
    await authClient.verifyCode(LOGIN_PHONE, CODE);
  });
  // A variable path, imported after loadPage so the router shares its auth module.
  const door = "../../router";
  const { routeTree } = (await import(/* @vite-ignore */ door)) as typeof import("../../router");
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [options.at ?? PATH] }),
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  );
  /** Calls to a job type path with method, query, headers and parsed body, in order. */
  const callsTo = (method: string, path: RegExp | string) =>
    browser.fetch.mock.calls
      .map(([input, init]) => ({
        url: new URL(String(input instanceof Request ? input.url : input), "http://x"),
        init,
      }))
      .filter(({ url, init }) => {
        if (!String(url).startsWith(API_URL)) return false;
        const same = typeof path === "string" ? url.pathname === path : path.test(url.pathname);
        return same && (init?.method ?? "GET").toUpperCase() === method;
      })
      .map(({ url, init }) => ({
        path: url.pathname,
        query: Object.fromEntries(url.searchParams),
        headers: new Headers(init?.headers),
        body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
      }));
  const lists = () => callsTo("GET", "/v1/job-types");
  const edits = () => callsTo("PATCH", /^\/v1\/job-types\/[^/]+$/);
  const adds = () => callsTo("POST", "/v1/job-types");
  const writes = () => [...edits(), ...adds()];
  const confirms = () => callsTo("POST", CONFIRM_PATH);
  const pathname = () => router.state.location.pathname;
  return { ...browser, router, pathname, lists, edits, adds, writes, confirms };
}

/** Open the step 2 page and wait for the job type rows. */
async function openLoaded(options: OpenOptions = {}) {
  const page = await open(options);
  await vi.waitFor(() => expect(rows().length).toBeGreaterThanOrEqual(LIVE.length));
  return page;
}

const atHome = (page: { pathname: () => string }) =>
  vi.waitFor(() => expect(page.pathname()).toBe("/"));

/** B290: once step 2 is done, step 3 (invite the first technician) shows, not the web home. */
const atStep3 = (page: { pathname: () => string }) =>
  vi.waitFor(() => expect(page.pathname()).toBe("/setup/invite"));

describe("from step 1 (B285)", () => {
  it('Given setup step 1 with good fields, when "Continue" saves the business and its phone, then `/setup/job-types` shows, not the web home', async () => {
    const page = await open({ businesses: {}, at: "/" });
    await vi.waitFor(() => expect(button("Continue")).toBeDefined());
    const field = (label: string) =>
      [...host.querySelectorAll("label")]
        .map((each) => {
          const id = each.getAttribute("for");
          return words(each) === label
            ? id
              ? host.querySelector<HTMLInputElement>(`#${CSS.escape(id)}`)
              : each.querySelector("input")
            : null;
        })
        .find(Boolean);
    const name = field("Business name");
    const phone = field("Business phone");
    if (!name || !phone) throw new Error("No step 1 fields");
    await act(async () => type(name, "Lopez Lock & Key"));
    await act(async () => type(phone, "(555) 300-1234"));

    await pressContinue();

    await vi.waitFor(() => expect(page.pathname()).toBe(PATH));
    await vi.waitFor(() =>
      expect(host.querySelector("main h1")?.textContent).toBe("Job types & prices"),
    );
  });

  it('Given setup step 1 and step 2, when they show, then their subtitles start "Step 1 of 3 ·" and "Step 2 of 3 ·"', async () => {
    await open({ businesses: {}, at: "/" });
    await vi.waitFor(() => expect(button("Continue")).toBeDefined());
    const step1 = words(host.querySelector("main"));
    act(() => root.unmount());
    root = createRoot(host);

    await openLoaded();

    const step2 = words(host.querySelector("main"));
    expect(step1).toContain("Step 1 of 3 · Used on emails and receipts your customers get.");
    expect(step2).toContain("Step 2 of 3 · Ready from your trade pack. Edit any line.");
  });
});

describe("page (B285)", () => {
  it('Given an owner on `/setup/job-types`, when the page shows, then it has "Job types & prices", "Step 2 of 3 · Ready from your trade pack. Edit any line.", the columns "Job type" and "Typical price", "+ Add a job type" and "Continue", inside the workspace sidebar', async () => {
    const page = await openLoaded();

    const main = host.querySelector("main");
    const headers = [...host.querySelectorAll("th")].map(words);

    expect(page.pathname()).toBe(PATH);
    expect(host.querySelector("nav")).not.toBeNull();
    expect(main?.querySelector("h1")?.textContent).toBe("Job types & prices");
    expect(words(main)).toContain("Step 2 of 3 · Ready from your trade pack. Edit any line.");
    expect(headers).toEqual(expect.arrayContaining(["Job type", "Typical price"]));
    expect(words(addButton())).toBe("+ Add a job type");
    expect(button("Continue")).toBeDefined();
    expect(main?.contains(button("Continue") ?? null)).toBe(true);
  });

  it("Given the business's live job types, when the page shows, then `GET /v1/job-types` is asked with the business id and there is one row per job type in the answered order, each with its name and its min and max price as dollars (blank when null)", async () => {
    const page = await openLoaded();

    const shown = values();

    expect(page.lists()[0]?.query).toEqual({ businessId: A });
    expect(rows()).toHaveLength(LIVE.length);
    expect(shown.map((row) => row[0])).toEqual(["House lockout", "Car lockout", "Safe opening"]);
    expect(shown.map((row) => [centsOf(row[1] ?? ""), centsOf(row[2] ?? "")])).toEqual([
      [null, null],
      [null, null],
      [9500, 15000],
    ]);
    expect(shown[2]?.[1]).toMatch(/95/);
    expect(shown[2]?.[1]).not.toMatch(/9500/);
  });

  it("Given job types are being read, when the page shows, then a loading state shows; given the read fails, then an error state with a retry shows", async () => {
    await open({ jobTypes: { list: ["hold"] } });

    await vi.waitFor(() => expect(host.querySelector('main [role="status"]')).not.toBeNull());

    expect(rows()).toHaveLength(0);
    act(() => root.unmount());
    root = createRoot(host);
    const failing = await open({
      jobTypes: { list: [{ status: 503, code: "database_busy" }, LIVE] },
    });
    await vi.waitFor(() => expect(button("Try again")).toBeDefined());
    expect(pageLines()).not.toBe("");
    await press(button("Try again"), "Try again");
    await vi.waitFor(() => expect(rows()).toHaveLength(LIVE.length));
    expect(failing.lists()).toHaveLength(2);
  });

  it("Given a signed-in person whose token holds no business with `business.manage`, when `/setup/job-types` opens, then the web home shows and no job type call is made", async () => {
    const page = await open({ businesses: OWNER });

    await atHome(page);

    expect(page.lists()).toEqual([]);
    expect(page.writes()).toEqual([]);
  });
});

describe("edit and add (B285)", () => {
  it('Given a row, when its name or prices are typed, then only that row changes on screen and no API call is made before "Continue"', async () => {
    const page = await openLoaded();
    const before = values();
    const callsBefore = page.fetch.mock.calls.filter(([input]) =>
      String(input).startsWith(API_URL),
    ).length;

    await fillRow(1, 0, "Car lockout 24/7");
    await fillRow(1, 1, "80");
    await fillRow(1, 2, "140");

    const after = values();
    // The fourth box is the owner's Tech share (B300), empty here.
    expect(after[1]).toEqual(["Car lockout 24/7", "80", "140", ""]);
    expect(after[0]).toEqual(before[0]);
    expect(after[2]).toEqual(before[2]);
    expect(page.writes()).toEqual([]);
    expect(
      page.fetch.mock.calls.filter(([input]) => String(input).startsWith(API_URL)).length,
    ).toBe(callsBefore);
  });

  it('Given "+ Add a job type" is pressed, when the table shows, then a new empty row is under the last one with the name box focused', async () => {
    await openLoaded();

    await pressAdd();

    expect(rows()).toHaveLength(LIVE.length + 1);
    expect(values()[LIVE.length]).toEqual(["", "", "", ""]);
    expect(document.activeElement).toBe(inputs(LIVE.length)[0]);
  });

  it('Given an empty name, a name over 60 characters, a price that is not money, a price over `MAX_QUOTED_PRICE_CENTS`, or a min above the max, when "Continue" is pressed, then each such row shows its line at once and no API call is made', async () => {
    const page = await openLoaded();
    await fillRow(0, 0, "");
    await fillRow(1, 0, "x".repeat(61));
    await fillRow(2, 1, "abc");
    await pressAdd();
    await fillRow(3, 0, "Rekey");
    await fillRow(3, 1, ((MAX_QUOTED_PRICE_CENTS + 1) / 100).toFixed(2));
    await pressAdd();
    await fillRow(4, 0, "Car key");
    await fillRow(4, 1, "200");
    await fillRow(4, 2, "100");

    await pressContinue();

    expect([0, 1, 2, 3, 4].map((row) => rowLine(row) !== "")).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
    expect(page.writes()).toEqual([]);
    expect(page.pathname()).toBe(PATH);
  });

  it('Given a new row with no name and no prices, when "Continue" is pressed, then it is skipped and no line shows', async () => {
    const page = await openLoaded();
    await pressAdd();

    await pressContinue();

    await atStep3(page);
    expect(page.adds()).toEqual([]);
    expect(page.writes()).toEqual([]);
  });
});

describe("continue (B285)", () => {
  it('Given setup step 2 with nothing changed, when "Continue" is pressed, then `/setup/invite` shows and no write call is made', async () => {
    const page = await openLoaded();

    await pressContinue();

    await atStep3(page);
    expect(page.writes()).toEqual([]);
  });

  it('Given a renamed row and a changed price on another row, when "Continue" is pressed, then `PATCH /v1/job-types/{jobTypeId}` is sent once per changed row, in table order, with the business id and only the changed fields (prices in cents, blank as null), then `/setup/invite` shows', async () => {
    const page = await openLoaded();
    await fillRow(0, 0, "Home lockout");
    await fillRow(1, 1, "$95");
    await fillRow(2, 2, "");

    await pressContinue();

    await atStep3(page);
    expect(page.edits().map(({ path, body }) => ({ path, body }))).toEqual([
      { path: `/v1/job-types/${LOCKOUT}`, body: { businessId: A, name: "Home lockout" } },
      { path: `/v1/job-types/${CAR}`, body: { businessId: A, priceMinCents: 9500 } },
      { path: `/v1/job-types/${SAFE}`, body: { businessId: A, priceMaxCents: null } },
    ]);
    expect(page.adds()).toEqual([]);
  });

  it('Given a new row named "Rekey" priced "$80" to "$120", when "Continue" is pressed, then `POST /v1/job-types` gets the business id, the name, icon `wrench`, 60 minutes, 8000 and 12000 cents and an Idempotency-Key, after the edits, then `/setup/invite` shows', async () => {
    const page = await openLoaded();
    await pressAdd();
    await fillRow(3, 0, "Rekey");
    await fillRow(3, 1, "$80");
    await fillRow(3, 2, "$120");
    await fillRow(0, 0, "Home lockout");

    await pressContinue();

    await atStep3(page);
    expect(page.adds()).toHaveLength(1);
    expect(page.adds()[0]?.body).toEqual({
      businessId: A,
      name: "Rekey",
      icon: "wrench",
      durationMinutes: 60,
      priceMinCents: 8000,
      priceMaxCents: 12000,
    });
    expect(page.adds()[0]?.headers.get("idempotency-key")).toMatch(UUID);
    const order = page.callOrder();
    expect(order.indexOf("POST /v1/job-types")).toBeGreaterThan(
      order.indexOf(`PATCH /v1/job-types/${LOCKOUT}`),
    );
    expect(order.indexOf(`PATCH /v1/job-types/${LOCKOUT}`)).toBeGreaterThanOrEqual(0);
  });

  it('Given `PATCH` answers 409 `job_type_name_taken` for a row, when it shows, then that row says "Another job type has this name.", the page stays and every typed value is kept', async () => {
    const page = await openLoaded({
      jobTypes: { edit: { status: 409, code: "job_type_name_taken" } },
    });
    await fillRow(1, 0, "House lockout");
    await fillRow(1, 1, "70");
    const typed = values();

    await pressContinue();

    await vi.waitFor(() => expect(rowLine(1)).toContain(TAKEN));
    expect(rowLine(0)).toBe("");
    expect(page.pathname()).toBe(PATH);
    expect(values()).toEqual(typed);
  });

  it("Given `PATCH` answers 400 with path `priceMinCents`, when it shows, then that row shows the min above max line", async () => {
    const page = await openLoaded({
      jobTypes: {
        edit: {
          status: 400,
          code: "validation_failed",
          details: [{ path: "priceMinCents", message: "Min price is above max price" }],
        },
      },
    });
    // The line the page's own check shows for a min above the max on this row.
    await fillRow(1, 1, "200");
    await fillRow(1, 2, "100");
    await pressContinue();
    const minAboveMax = rowLine(1);
    expect(minAboveMax).not.toBe("");
    await fillRow(1, 2, "");

    await pressContinue();

    await vi.waitFor(() => expect(page.edits()).toHaveLength(1));
    await vi.waitFor(() => expect(rowLine(1)).toBe(minAboveMax));
    expect(page.pathname()).toBe(PATH);
  });

  it("Given `POST` answers 409 `job_types_full`, when it shows, then a page line says the business has the most job types it can have", async () => {
    const page = await openLoaded({ jobTypes: { add: { status: 409, code: "job_types_full" } } });
    await pressAdd();
    await fillRow(3, 0, "Rekey");

    await pressContinue();

    await vi.waitFor(() => expect(pageLines()).toMatch(/most job types/i));
    expect(pageLines()).not.toMatch(RETRY);
    expect(page.pathname()).toBe(PATH);
  });

  it.each([
    ["answers 403", { status: 403, code: "forbidden" }],
    ["answers 404", { status: 404, code: "not_found" }],
    ["answers 503", { status: 503, code: "database_busy" }],
    ["fails on the network", "network"],
  ] as [string, ApiAnswer][])(
    'Given a write %s, when "Continue" is pressed, then the retry line shows and the page stays with every typed value',
    async (_case, answer) => {
      const page = await openLoaded({ jobTypes: { edit: answer, add: answer } });
      await fillRow(0, 0, "Home lockout");
      await pressAdd();
      await fillRow(3, 0, "Rekey");
      await fillRow(3, 1, "80");
      const typed = values();

      await pressContinue();

      await vi.waitFor(() => expect(pageLines()).toMatch(RETRY));
      expect(page.pathname()).toBe(PATH);
      expect(values()).toEqual(typed);
    },
  );

  it.each([
    [
      "an edit",
      { edit: [{ status: 200 }, { status: 503, code: "database_busy" }, { status: 200 }] },
      { edits: [LOCKOUT, CAR, CAR], adds: 0 },
      () => fillRow(1, 0, "Car lockout 24/7"),
    ],
    [
      "a new row",
      { add: [{ status: 503, code: "database_busy" }, { status: 201 }] },
      { edits: [LOCKOUT], adds: 2 },
      async () => {
        await pressAdd();
        await fillRow(3, 0, "Rekey");
      },
    ],
  ] as [string, JobTypeAnswers, { edits: string[]; adds: number }, () => Promise<void>][])(
    'Given the first row saved and the second failed (%s), when "Continue" is pressed again, then only the second row (and later ones) is sent, a new row again with the same Idempotency-Key',
    async (_case, answers, expected, changeSecond) => {
      const page = await openLoaded({ jobTypes: answers });
      await fillRow(0, 0, "Home lockout");
      await changeSecond();
      await pressContinue();
      await vi.waitFor(() => expect(pageLines()).toMatch(RETRY));

      await pressContinue();

      await atStep3(page);
      expect(page.edits().map((call) => call.path)).toEqual(
        expected.edits.map((id) => `/v1/job-types/${id}`),
      );
      const keys = page.adds().map((call) => call.headers.get("idempotency-key"));
      expect(keys).toHaveLength(expected.adds);
      expect(new Set(keys).size).toBe(expected.adds === 0 ? 0 : 1);
      expect(keys.every((key) => UUID.test(key ?? ""))).toBe(true);
    },
  );

  it("Given `PATCH` answers a job type with a new id (jobs use the old one), when that row is changed again and saved, then the new id is used", async () => {
    const page = await openLoaded({
      jobTypes: {
        edit: [{ newId: NEW_ID }, { status: 503, code: "database_busy" }, { status: 200 }],
      },
    });
    await fillRow(0, 0, "Home lockout");
    await fillRow(1, 0, "Car lockout 24/7");
    await pressContinue();
    await vi.waitFor(() => expect(pageLines()).toMatch(RETRY));

    await fillRow(0, 0, "Home lockout 24/7");
    await pressContinue();

    await atStep3(page);
    const sent = page.edits().map(({ path, body }) => ({ path, body }));
    expect(sent[0]?.path).toBe(`/v1/job-types/${LOCKOUT}`);
    expect(sent).toContainEqual({
      path: `/v1/job-types/${NEW_ID}`,
      body: { businessId: A, name: "Home lockout 24/7" },
    });
    expect(sent.filter((call) => call.path === `/v1/job-types/${LOCKOUT}`)).toHaveLength(1);
  });

  it('Given a save is running, when "Continue" is pressed again, then no second call is made', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const page = await openLoaded({ jobTypes: { holdWrites: () => held } });
    await fillRow(0, 0, "Home lockout");

    await pressContinue();
    await pressContinue();
    await act(async () => button("Continue")?.click());
    release();

    await atStep3(page);
    expect(page.edits()).toHaveLength(1);
  });
});

describe("from step 2 (B290)", () => {
  it('Given setup step 2 with changed rows, when "Continue" saves them all, then `/setup/invite` shows, not the web home', async () => {
    const page = await openLoaded();
    await fillRow(0, 0, "Home lockout");
    await pressAdd();
    await fillRow(3, 0, "Rekey");

    await pressContinue();

    await atStep3(page);
    expect(page.edits()).toHaveLength(1);
    expect(page.adds()).toHaveLength(1);
    await vi.waitFor(() =>
      expect(host.querySelector("main h1")?.textContent).toBe("Invite your first technician"),
    );
  });
});

describe("own business (B291)", () => {
  // Spec: agent-os/specs/2026-12-19-1245-setup-own-business
  const B = "0193b6a0-7c00-7000-8000-00000000000b";
  const C = "0193b6a0-7c00-7000-8000-00000000000c";
  const BOTH = { [A]: OWNER_ACTIONS, [B]: OWNER_ACTIONS };
  const searchOf = (page: { router: { state: { location: { search: unknown } } } }) =>
    page.router.state.location.search;

  it("Given setup step 1 makes business B, when it is done, then `/setup/job-types?businessId=B` shows", async () => {
    const page = await open({ businesses: {}, at: "/" });
    await vi.waitFor(() => expect(button("Continue")).toBeDefined());
    const field = (label: string) =>
      [...host.querySelectorAll("label")]
        .map((each) => {
          const id = each.getAttribute("for");
          return words(each) === label
            ? id
              ? host.querySelector<HTMLInputElement>(`#${CSS.escape(id)}`)
              : each.querySelector("input")
            : null;
        })
        .find(Boolean);
    const name = field("Business name");
    const phone = field("Business phone");
    if (!name || !phone) throw new Error("No step 1 fields");
    await act(async () => type(name, "Lopez Lock & Key"));
    await act(async () => type(phone, "(555) 300-1234"));

    await pressContinue();

    await vi.waitFor(() => expect(page.pathname()).toBe(PATH));
    const made = page.apiCallsTo("POST", "/v1/businesses")[0]?.body.id;
    expect(made).toMatch(UUID);
    await vi.waitFor(() => expect(searchOf(page)).toEqual({ businessId: made }));
  });

  it('Given step 2 opened with `businessId=B`, when "Continue" is done, then `/setup/invite?businessId=B` shows', async () => {
    const page = await openLoaded({ businesses: BOTH, at: `${PATH}?businessId=${B}` });

    await pressContinue();

    await atStep3(page);
    expect(searchOf(page)).toEqual({ businessId: B });
  });

  it("Given a token with `business.manage` in A and B (A's id lower), when `/setup/job-types?businessId=B` opens, then job types are read and saved for B, never A", async () => {
    const page = await openLoaded({ businesses: BOTH, at: `${PATH}?businessId=${B}` });
    await fillRow(0, 0, "Home lockout");
    await pressAdd();
    await fillRow(3, 0, "Rekey");

    await pressContinue();

    await atStep3(page);
    expect(page.lists().map((call) => call.query.businessId)).toEqual([B]);
    expect(page.writes().map((call) => call.body.businessId)).toEqual([B, B]);
  });

  it.each([
    ["not in the token", { [A]: OWNER_ACTIONS }, C],
    ["in the token without it", { [A]: OWNER_ACTIONS, [B]: ["job.create"] }, B],
  ] as [string, Record<string, readonly string[]>, string][])(
    "Given `businessId` names a business the token does not hold with `business.manage` (%s), when step 2 opens, then the web home shows and no job types call is made",
    async (_case, businesses, wanted) => {
      const page = await open({ businesses, at: `${PATH}?businessId=${wanted}` });

      await atHome(page);

      expect(page.lists()).toEqual([]);
      expect(page.writes()).toEqual([]);
    },
  );

  it("Given `businessId` is not a uuid, when step 2 opens, then it is treated as missing", async () => {
    const page = await open({ businesses: BOTH, at: `${PATH}?businessId=${B.slice(0, -1)}x` });

    await atHome(page);

    expect(page.lists()).toEqual([]);
    expect(page.writes()).toEqual([]);
  });

  it("Given no `businessId` and exactly one business with `business.manage`, when step 2 opens, then it uses that business", async () => {
    const page = await openLoaded({ businesses: { [A]: ["job.create"], [B]: OWNER_ACTIONS } });

    await pressContinue();

    await atStep3(page);
    expect(page.lists().map((call) => call.query.businessId)).toEqual([B]);
  });

  it("Given no `businessId` and two businesses with `business.manage`, when step 2 opens, then the web home shows and no call is made", async () => {
    const page = await open({ businesses: BOTH });

    await atHome(page);

    expect(page.lists()).toEqual([]);
    expect(page.writes()).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-23-0043-trade-packs (B488)
describe("continue confirms setup (B488)", () => {
  const B = "0193b6a0-7c00-7000-8000-00000000000b";

  it("Given nothing changed, when Continue is pressed, then setup is confirmed for that business and the invite step opens", async () => {
    const page = await openLoaded({
      businesses: { [A]: OWNER_ACTIONS, [B]: OWNER_ACTIONS },
      at: `${PATH}?businessId=${B}`,
    });

    await pressContinue();

    await atStep3(page);
    expect(page.confirms().map((call) => call.body)).toEqual([{ businessId: B }]);
    expect(page.writes()).toEqual([]);
  });

  it("Given a changed job type, when Continue is pressed, then it is saved first and setup is confirmed after", async () => {
    const page = await openLoaded();
    await fillRow(0, 0, "Home lockout");
    await pressAdd();
    await fillRow(3, 0, "Rekey");

    await pressContinue();

    await atStep3(page);
    const sent = page.callOrder().filter((call) => /^(PATCH|POST) \/v1\//.test(call));
    expect(sent).toEqual([
      `PATCH /v1/job-types/${LOCKOUT}`,
      "POST /v1/job-types",
      `POST ${CONFIRM_PATH}`,
    ]);
  });

  it("Given a job type that fails to save, when Continue is pressed, then setup is not confirmed and the page stays", async () => {
    const page = await openLoaded({
      jobTypes: { edit: [{ status: 503, code: "database_busy" }, { status: 200 }] },
    });
    await fillRow(0, 0, "Home lockout");

    await pressContinue();

    await vi.waitFor(() => expect(pageLines()).toMatch(RETRY));
    expect(page.pathname()).toBe(PATH);
    expect(page.confirms()).toEqual([]);
    // The same page does confirm once the save works.
    await pressContinue();
    await atStep3(page);
    expect(page.confirms()).toHaveLength(1);
  });

  it.each([
    ["answers 403", { status: 403, code: "permission_denied" }],
    ["answers 503", { status: 503, code: "database_busy" }],
    ["fails on the network", "network"],
  ] as [string, ApiAnswer][])(
    "Given the confirm %s, when Continue is pressed, then the invite step still opens",
    async (_case, confirm) => {
      const page = await openLoaded({ jobTypes: { confirm } });

      await pressContinue();

      await atStep3(page);
      expect(page.confirms()).toHaveLength(1);
    },
  );

  it("Given the confirm never answers, when Continue is pressed, then the invite step opens after 5 seconds", async () => {
    const page = await openLoaded({ jobTypes: { confirm: "never" } });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    await pressContinue();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4900);
    });
    expect(page.confirms()).toHaveLength(1);
    expect(page.pathname()).toBe(PATH);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    vi.useRealTimers();
    await atStep3(page);
  });
});

describe("text and styles (B285)", () => {
  const known = Object.values(en)
    .filter((entry): entry is string => typeof entry === "string")
    .map(
      (word) =>
        new RegExp(
          `^${word
            .split(/\{[a-zA-Z]+\}/)
            .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
            .join(".+")}$`,
        ),
    );

  const ATTRIBUTES = ["placeholder", "aria-label", "title", "alt"];

  /** Words in attributes people read or hear. */
  const attributeWords = (within: Element) =>
    [...within.querySelectorAll("[placeholder], [aria-label], [title], [alt]")].flatMap((element) =>
      ATTRIBUTES.map((name) => element.getAttribute(name)?.trim() ?? "").filter(Boolean),
    );

  /** Words in the page's <main> (the sidebar has its own tests). */
  function wordsOnPage(): string[] {
    const main = host.querySelector("main");
    if (!main) return ["(no main)"];
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    const found: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const word = node.textContent?.trim();
      if (word) found.push(word);
    }
    return [...found, ...attributeWords(main)];
  }

  function rawColorsOnPage(): string[] {
    const colorName = /color|background|border|outline|fill|stroke|shadow/i;
    return [...(host.querySelector("main")?.querySelectorAll<HTMLElement>("[style]") ?? [])]
      .flatMap((element) =>
        Array.from({ length: element.style.length }, (_, index) => element.style.item(index))
          .filter((name) => colorName.test(name))
          .map((name) => `${name}: ${element.style.getPropertyValue(name)}`),
      )
      .filter((declaration) =>
        /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(|\b(?:white|black|red|green|blue|gray|grey)\b/i.test(
          declaration.replace(/var\([^)]*\)/g, ""),
        ),
      );
  }

  it("Given the step 2 page, then every word comes from `t()`, no trade name is written in the code, and every color from a `tokens.css` variable", async () => {
    await openLoaded();
    const shownWords = wordsOnPage();
    const colors = rawColorsOnPage();
    await pressAdd();
    await fillRow(0, 1, "abc");
    await pressContinue();
    const lineWords = wordsOnPage();
    colors.push(...rawColorsOnPage());
    const sources = [
      "./job-types-steps.ts",
      "./hooks/use-setup-job-types.ts",
      "./pages/setup-job-types-page.tsx",
    ].map((file) => {
      try {
        return readFileSync(new URL(file, import.meta.url), "utf8");
      } catch {
        return `missing ${file}`;
      }
    });

    const leftovers = [...shownWords, ...lineWords].filter(
      (word) => !known.some((re) => re.test(word)),
    );

    expect(shownWords).toContain("Job types & prices");
    expect(leftovers).toEqual([]);
    expect(colors).toEqual([]);
    expect(sources.filter((source) => source.startsWith("missing "))).toEqual([]);
    expect(sources.filter((source) => /locksmith/i.test(source))).toEqual([]);
  });
});
