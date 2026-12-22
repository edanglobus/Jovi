// B300 acceptance: the "Tech share (optional)" column on business setup step 2, in a real DOM on
// the real router (root AuthGate, shell layout) with the real Supabase adapter and the web API
// client on a stubbed fetch (no network).
// Spec: agent-os/specs/2026-12-21-0026-web-job-type-tech-share
// Design: design/web/new-job-type-share-big-exports-and-past-members-web/
// setup-job-types-and-prices-tech-share.png (253:12562), ...-tech-share-error.png (253:12797)
// Assumed markup (B285's, plus one box): each job type is one <tbody><tr> with four inputs in
// order: name, min price, max price, tech share. Clear is a button or link named "Clear" in the
// row. A row's line is a role="alert" inside the row or the note an input's aria-describedby
// points to; page lines are role="alert" outside the table.
import { readFileSync } from "node:fs";
import type { PhoneE164 } from "@jovi/shared";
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
  OWNER_ACTIONS,
  stubBrowser,
} from "../../../test/auth.fake";
import { en } from "../../i18n/en";
// The first load of the whole router builds every page. Load it here, before a test's 5 s starts
// (B362, B409); each test still gets its own fresh copy from loadPage.
import "../../router";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LOGIN_PHONE = "+15552140198" as PhoneE164;
const API_URL = "https://api.example.com";
const PATH = "/setup/job-types";
const RETRY = /try again/i;
const HEADER = "Tech share (optional)";
const INFO =
  "Tech share is optional. Empty means each tech's own share, or the business default (35%). Clear empties it. A single job can still get its own share.";
const PLACEHOLDER = "Tech's own";
const PERCENT_LINE = "Whole percent, 0 to 100";
const NAME_MISSING = en["setUpJobTypes.nameMissing"];
const PRICE_INVALID = en["setUpJobTypes.priceInvalid"];
const DEFAULT_PERCENT = 35;

const LOCKOUT = "0193b6a0-7c00-7000-8000-0000000001c3";
const REKEY = "0193b6a0-7c00-7000-8000-0000000001a1";
const SAFE = "0193b6a0-7c00-7000-8000-0000000001b2";
const NEW_ID = "0193b6a0-7c00-7000-8000-0000000001d4";
const ADDED = ["0193b6a0-7c00-7000-8000-0000000001e5", "0193b6a0-7c00-7000-8000-0000000001f6"];

/** Business A without `team.manage`: the page shows (B285), the column does not. */
const NO_TEAM = ["business.manage", "job.create", "job.view_all"] as const;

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

const jobType = (id: string, name: string): JobTypeRow => ({
  id,
  key: name.toLowerCase().replace(/\W+/g, "_"),
  name,
  icon: "key",
  durationMinutes: 45,
  priceMinCents: null,
  priceMaxCents: null,
  fields: [],
});

/** The business's live job types in the order the API answers them. */
const LIVE = [
  jobType(LOCKOUT, "House lockout"),
  jobType(REKEY, "Rekey"),
  jobType(SAFE, "Safe opening"),
];

/** "Rekey" 40%, the others not set. */
const PERCENTS: Record<string, number | null> = { [LOCKOUT]: null, [REKEY]: 40, [SAFE]: null };

type EditAnswer = ApiAnswer | { newId: string };

interface Answers {
  /** GET /v1/job-types, one per call (the last repeats). Default 200 with LIVE. */
  list?: ApiAnswer[];
  /** GET /v1/job-types/percents, one per call (the last repeats). Default 200 with PERCENTS. */
  percents?: ApiAnswer[];
  /** GET /v1/businesses/{businessId}/split. Default 200 with 35. */
  split?: ApiAnswer;
  /** PATCH /v1/job-types/{id}, one per call (the last repeats). Default 200 with the change. */
  edit?: EditAnswer[];
  /** POST /v1/job-types, one per call (the last repeats). Default 201 with an id from ADDED. */
  add?: ApiAnswer[];
  /** PUT /v1/job-types/{id}/percent, one per call (the last repeats). Default 200. */
  percent?: ApiAnswer[];
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function nth<T>(list: T[] | undefined, index: number): T | undefined {
  if (list === undefined) return undefined;
  return list[Math.min(index, list.length - 1)];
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

interface Sent {
  method: string;
  path: string;
  body: Record<string, unknown>;
}

/**
 * The jobs module's job type routes (B112, B298) and the business split (B110) on top of the auth
 * fake's fetch. Every other call goes to the auth fake.
 */
function stubRoutes(fetch: ReturnType<typeof stubBrowser>["fetch"], answers: Answers) {
  const other = fetch.getMockImplementation();
  const names = new Map(LIVE.map((each) => [each.id, each.name]));
  const count = { list: 0, percents: 0, edit: 0, add: 0, percent: 0 };

  const list = () => {
    const given = nth(answers.list, count.list);
    count.list += 1;
    return failure(given) ?? json(200, { jobTypes: LIVE });
  };

  const percents = () => {
    const given = nth(answers.percents, count.percents);
    count.percents += 1;
    return (
      failure(given) ??
      json(200, {
        percents: LIVE.map((each) => ({
          jobTypeId: each.id,
          name: each.name,
          techPercent: PERCENTS[each.id] ?? null,
        })),
      })
    );
  };

  const split = (businessId: string) =>
    failure(answers.split) ??
    json(200, { split: { businessId, defaultTechPercent: DEFAULT_PERCENT } });

  const edit = (id: string, body: Record<string, unknown>) => {
    const given = nth(answers.edit, count.edit);
    count.edit += 1;
    const failed = failure(given);
    if (failed) return failed;
    const { businessId: _business, ...changes } = body;
    const nextId = given && typeof given === "object" && "newId" in given ? given.newId : id;
    const next = { ...jobType(nextId, names.get(id) ?? "Job"), ...changes, id: nextId };
    names.set(nextId, String(next.name));
    return json(200, { jobType: next });
  };

  const add = (body: Record<string, unknown>) => {
    const given = nth(answers.add, count.add);
    const id = ADDED[count.add] ?? crypto.randomUUID();
    count.add += 1;
    const failed = failure(given);
    if (failed) return failed;
    const { businessId: _business, ...fields } = body;
    names.set(id, String(fields.name));
    return json(201, { jobType: { ...jobType(id, "Job"), ...fields, id } });
  };

  const percent = (id: string, body: Record<string, unknown>) => {
    const given = nth(answers.percent, count.percent);
    count.percent += 1;
    return (
      failure(given) ??
      json(200, {
        percent: { jobTypeId: id, name: names.get(id) ?? "Job", techPercent: body.techPercent },
      })
    );
  };

  /** "METHOD path pattern" to its answer; the pattern's group is the id. */
  const routes: [string, RegExp, (id: string, body: Record<string, unknown>) => Response][] = [
    ["GET", /^\/v1\/job-types$/, () => list()],
    ["GET", /^\/v1\/job-types\/percents$/, () => percents()],
    ["POST", /^\/v1\/job-types$/, (_id, body) => add(body)],
    ["GET", /^\/v1\/businesses\/([^/]+)\/split$/, (id) => split(id)],
    ["PUT", /^\/v1\/job-types\/([^/]+)\/percent$/, percent],
    ["PATCH", /^\/v1\/job-types\/([^/]+)$/, edit],
  ];

  const route = ({ method, path, body }: Sent): Response | null => {
    for (const [wanted, pattern, answer] of routes) {
      const match = pattern.exec(path);
      if (method === wanted && match) return answer(match[1] ?? "", body);
    }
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

/** This test's signal: aborted when it runs out of time. */
let signal: AbortSignal;
/** The step now running. A test that ran out of time still finishes it. */
let running: Promise<unknown> = Promise.resolve();

/**
 * One step of a test. A test out of time starts no new step, and afterEach waits for the running
 * one: two tests inside React's `act` at once break every test after them (B409).
 */
async function step<T>(work: () => PromiseLike<T>): Promise<T> {
  signal.throwIfAborted();
  const result = Promise.resolve(work());
  running = result.catch(() => undefined);
  return result;
}

const waitFor = (check: () => void) => step(() => vi.waitFor(check));

beforeEach((test) => {
  signal = test.signal;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  await running;
  // Lets a test out of time reach its next step, and stop there, before the next test starts.
  await new Promise((done) => setTimeout(done));
  act(() => root.unmount());
  host.remove();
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
const headers = () => [...host.querySelectorAll("th")].map(words);
const mainWords = () => words(host.querySelector("main"));

/** The row's tech share box: its fourth input. */
const shareBox = (row: number) => inputs(row)[3];

/** The row's Clear link (a button or a link). */
const clearOf = (row: number) =>
  [...(rows()[row]?.querySelectorAll<HTMLElement>("button, a") ?? [])].find(
    (each) => words(each) === "Clear",
  );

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

async function fillRow(row: number, cell: 0 | 1 | 2, value: string) {
  const input = inputs(row)[cell];
  if (!input) throw new Error(`No input ${cell} in row ${row}`);
  await step(() => act(async () => type(input, value)));
}

async function fillShare(row: number, value: string) {
  const input = shareBox(row);
  if (!input) throw new Error(`No Tech share box in row ${row}`);
  await step(() => act(async () => type(input, value)));
}

async function press(target: HTMLElement | undefined, name: string) {
  if (!target) throw new Error(`No "${name}" on the page`);
  await step(() =>
    act(async () => {
      if (target instanceof HTMLButtonElement && target.type === "submit" && target.form) {
        target.form.requestSubmit(target);
      } else target.click();
    }),
  );
}

const pressContinue = () => press(button("Continue"), "Continue");
const pressAdd = () => press(addButton(), "+ Add a job type");

interface OpenOptions {
  /** The token's businesses. Default: business A with the owner's actions. */
  businesses?: Record<string, readonly string[]>;
  answers?: Answers;
}

/** Signed in, on the real router (root gate, shell) at the step 2 path. */
const open = (options: OpenOptions = {}) => step(() => openPage(options));

async function openPage(options: OpenOptions) {
  const browser = stubBrowser({
    businesses: (options.businesses ?? { [A]: OWNER_ACTIONS }) as never,
  });
  stubRoutes(browser.fetch, options.answers ?? {});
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
    history: createMemoryHistory({ initialEntries: [PATH] }),
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  );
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
        body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
      }));
  const lists = () => callsTo("GET", "/v1/job-types");
  const percentReads = () => callsTo("GET", "/v1/job-types/percents");
  const splitReads = () => callsTo("GET", /^\/v1\/businesses\/[^/]+\/split$/);
  const edits = () => callsTo("PATCH", /^\/v1\/job-types\/[^/]+$/);
  const adds = () => callsTo("POST", "/v1/job-types");
  const sets = () => callsTo("PUT", /^\/v1\/job-types\/[^/]+\/percent$/);
  const writes = () => [...edits(), ...adds(), ...sets()];
  const apiCount = () =>
    browser.fetch.mock.calls.filter(([input]) => String(input).startsWith(API_URL)).length;
  const pathname = () => router.state.location.pathname;
  return {
    ...browser,
    pathname,
    lists,
    percentReads,
    splitReads,
    edits,
    adds,
    sets,
    writes,
    apiCount,
  };
}

/** Open the step 2 page and wait for the job type rows. */
async function openLoaded(options: OpenOptions = {}) {
  const page = await open(options);
  await waitFor(() => expect(rows().length).toBeGreaterThanOrEqual(LIVE.length));
  return page;
}

/** Open the step 2 page and wait for the saved percents in the boxes ("Rekey" at 40%). */
async function openWithShares(options: OpenOptions = {}) {
  const page = await openLoaded(options);
  await waitFor(() => expect(shareBox(1)?.value).toBe("40%"));
  return page;
}

const atStep3 = (page: { pathname: () => string }) =>
  waitFor(() => expect(page.pathname()).toBe("/setup/invite"));

const sentPercents = (page: { sets: () => { path: string; body: Record<string, unknown> }[] }) =>
  page.sets().map(({ path, body }) => ({ path, body }));

const percentPath = (id: string) => `/v1/job-types/${id}/percent`;

describe("column and read (B300)", () => {
  it('Given an owner (`team.manage`) on `/setup/job-types`, when the page shows, then the table has a "Tech share (optional)" column and the line "Tech share is optional. Empty means each tech\'s own share, or the business default (35%). Clear empties it. A single job can still get its own share." is under it', async () => {
    await openLoaded();

    const table = host.querySelector("main table");
    const info = [...host.querySelectorAll("main *")].find(
      (each) => words(each) === INFO && ![...each.children].some((child) => words(child) === INFO),
    );

    expect(headers()).toContain(HEADER);
    await waitFor(() => expect(mainWords()).toContain(INFO));
    expect(info).toBeDefined();
    expect(table?.contains(info ?? null)).toBe(false);
    expect(
      table && info ? table.compareDocumentPosition(info) & Node.DOCUMENT_POSITION_FOLLOWING : 0,
    ).toBeTruthy();
  });

  it('Given `listJobTypePercents` answers 40 for "Rekey" and null for the others, when the page shows, then the "Rekey" box holds `40%` with a Clear link, and the other boxes are empty with the placeholder "Tech\'s own" and no Clear', async () => {
    await openLoaded();

    await waitFor(() => expect(shareBox(1)?.value).toBe("40%"));

    expect(clearOf(1)).toBeDefined();
    for (const row of [0, 2]) {
      expect(shareBox(row)?.value).toBe("");
      expect(shareBox(row)?.getAttribute("placeholder")).toBe(PLACEHOLDER);
      expect(clearOf(row)).toBeUndefined();
    }
  });

  it("Given the page shows, then `GET /v1/job-types/percents` and `GET /v1/businesses/{businessId}/split` are asked with the page's business id", async () => {
    const page = await openLoaded();

    await waitFor(() => expect(page.splitReads()).toHaveLength(1));

    expect(page.percentReads().map((call) => call.query)).toEqual([{ businessId: A }]);
    expect(page.splitReads().map((call) => call.path)).toEqual([`/v1/businesses/${A}/split`]);
  });

  it("Given the percents read fails, when the page shows, then the error state with a retry shows, and retry asks job types and percents again", async () => {
    const page = await open({ answers: { percents: [{ status: 503, code: "database_busy" }] } });

    await waitFor(() => expect(button("Try again")).toBeDefined());
    expect(rows()).toHaveLength(0);
    await press(button("Try again"), "Try again");

    await waitFor(() => expect(page.percentReads()).toHaveLength(2));
    expect(page.lists()).toHaveLength(2);
  });

  it("Given the split read fails, when the page shows, then the info line shows without the default percent and the table still shows", async () => {
    const page = await open({ answers: { split: { status: 503, code: "database_busy" } } });

    await waitFor(() => expect(page.splitReads()).toHaveLength(1));
    await waitFor(() => expect(mainWords()).toContain("Tech share is optional."));

    expect(rows()).toHaveLength(LIVE.length);
    expect(headers()).toContain(HEADER);
    expect(mainWords()).not.toContain(`${DEFAULT_PERCENT}%`);
    expect(button("Try again")).toBeUndefined();
  });

  it("Given a business in the token without `team.manage` (but with `business.manage`), when the page shows, then there is no Tech share column, no info line, and no percents or split call", async () => {
    const page = await openLoaded({ businesses: { [A]: NO_TEAM } });

    const shown = mainWords();

    expect(headers()).not.toContain(HEADER);
    expect(shown).not.toContain("Tech share is optional.");
    expect(inputs(0)).toHaveLength(3);
    expect(page.percentReads()).toEqual([]);
    expect(page.splitReads()).toEqual([]);
  });
});

describe("edit and check (B300)", () => {
  it('Given the "Rekey" box, when Clear is pressed, then the box is empty, Clear hides, and no API call is made', async () => {
    const page = await openWithShares();
    const callsBefore = page.apiCount();

    await press(clearOf(1), "Clear");

    expect(shareBox(1)?.value).toBe("");
    expect(clearOf(1)).toBeUndefined();
    expect(page.apiCount()).toBe(callsBefore);
  });

  it.each(["45", "45%"])("Given a box, when `%s` is typed, then it counts as 45", async (typed) => {
    const page = await openWithShares();
    await fillShare(0, typed);

    await pressContinue();

    await atStep3(page);
    expect(sentPercents(page)).toEqual([
      { path: percentPath(LOCKOUT), body: { businessId: A, techPercent: 45 } },
    ]);
  });

  it.each(["37.5", "140", "-1", "abc"])(
    'Given a box with `%s`, when Continue is pressed, then the row shows "Whole percent, 0 to 100" under the box, with any other row lines at once, and no API call is made',
    async (typed) => {
      const page = await openWithShares();
      await fillShare(0, typed);
      await fillRow(0, 1, "abc");
      await fillRow(2, 0, "");

      await pressContinue();

      expect(rowLine(0)).toContain(PERCENT_LINE);
      expect(rowLine(0)).toContain(PRICE_INVALID);
      expect(rowLine(2)).toContain(NAME_MISSING);
      expect(rowLine(1)).toBe("");
      expect(page.writes()).toEqual([]);
      expect(page.pathname()).toBe(PATH);
    },
  );

  it("Given a new row with only a percent typed, when Continue is pressed, then it shows the name missing line and no API call is made", async () => {
    const page = await openWithShares();
    await pressAdd();
    await fillShare(LIVE.length, "30");

    await pressContinue();

    expect(rowLine(LIVE.length)).toContain(NAME_MISSING);
    expect(page.writes()).toEqual([]);
    expect(page.pathname()).toBe(PATH);
  });
});

describe("continue (B300)", () => {
  it("Given no percent changed, when Continue is pressed, then no `setJobTypePercent` call is made", async () => {
    const page = await openWithShares();

    await pressContinue();

    await atStep3(page);
    expect(page.sets()).toEqual([]);
  });

  it('Given "Rekey" cleared and another type set to 45, when Continue is pressed, then `PUT /v1/job-types/{jobTypeId}/percent` is sent once per changed row, in table order, with the business id and `techPercent` null and 45, then setup step 3 shows', async () => {
    const page = await openWithShares();
    await press(clearOf(1), "Clear");
    await fillShare(0, "45");

    await pressContinue();

    await atStep3(page);
    expect(sentPercents(page)).toEqual([
      { path: percentPath(LOCKOUT), body: { businessId: A, techPercent: 45 } },
      { path: percentPath(REKEY), body: { businessId: A, techPercent: null } },
    ]);
  });

  it("Given a renamed row whose edit answers a new id, and its percent changed, when Continue is pressed, then the percent is sent after the edit, on the new id", async () => {
    const page = await openWithShares({ answers: { edit: [{ newId: NEW_ID }] } });
    await fillRow(1, 0, "Rekey all locks");
    await fillShare(1, "50");

    await pressContinue();

    await atStep3(page);
    expect(sentPercents(page)).toEqual([
      { path: percentPath(NEW_ID), body: { businessId: A, techPercent: 50 } },
    ]);
    const order = page.callOrder();
    expect(order.indexOf(`PATCH /v1/job-types/${REKEY}`)).toBeGreaterThanOrEqual(0);
    expect(order.indexOf(`PUT ${percentPath(NEW_ID)}`)).toBeGreaterThan(
      order.indexOf(`PATCH /v1/job-types/${REKEY}`),
    );
  });

  it("Given a renamed row whose edit answers a new id and its percent unchanged, when Continue is pressed, then no percent call is made for it", async () => {
    const page = await openWithShares({ answers: { edit: [{ newId: NEW_ID }] } });
    await fillRow(1, 0, "Rekey all locks");

    await pressContinue();

    await atStep3(page);
    expect(page.edits()).toHaveLength(1);
    expect(page.sets()).toEqual([]);
  });

  it('Given a new row "Rekey 2" with 30, when Continue is pressed, then its percent is sent after `addJobType`, on the id `addJobType` answered; a new row with an empty box sends no percent', async () => {
    const page = await openWithShares();
    await pressAdd();
    await fillRow(LIVE.length, 0, "Rekey 2");
    await fillShare(LIVE.length, "30");
    await pressAdd();
    await fillRow(LIVE.length + 1, 0, "Lock change");

    await pressContinue();

    await atStep3(page);
    expect(page.adds()).toHaveLength(2);
    expect(sentPercents(page)).toEqual([
      { path: percentPath(ADDED[0] ?? ""), body: { businessId: A, techPercent: 30 } },
    ]);
    const order = page.callOrder();
    expect(order.indexOf(`PUT ${percentPath(ADDED[0] ?? "")}`)).toBeGreaterThan(
      order.indexOf("POST /v1/job-types"),
    );
  });

  it('Given `setJobTypePercent` answers 400 with path `techPercent`, when it shows, then that row shows "Whole percent, 0 to 100" and the page stays', async () => {
    const page = await openWithShares({
      answers: {
        percent: [
          {
            status: 400,
            code: "validation_failed",
            details: [{ path: "techPercent", message: "Too big" }],
          },
        ],
      },
    });
    await fillShare(0, "45");

    await pressContinue();

    await waitFor(() => expect(page.sets()).toHaveLength(1));
    await waitFor(() => expect(rowLine(0)).toContain(PERCENT_LINE));
    expect(page.pathname()).toBe(PATH);
  });

  it.each([
    ["answers 403", { status: 403, code: "forbidden" }],
    ["answers 404", { status: 404, code: "not_found" }],
    ["answers 503", { status: 503, code: "database_busy" }],
    ["fails on the network", "network"],
  ] as [string, ApiAnswer][])(
    "Given `setJobTypePercent` %s, when Continue is pressed, then the retry line shows and the page stays with every typed value",
    async (_case, answer) => {
      const page = await openWithShares({ answers: { percent: [answer] } });
      await fillRow(0, 0, "Home lockout");
      await fillShare(0, "45");
      await fillShare(2, "20");
      const typed = values();

      await pressContinue();

      await waitFor(() => expect(pageLines()).toMatch(RETRY));
      expect(page.sets().length).toBeGreaterThan(0);
      expect(page.pathname()).toBe(PATH);
      expect(values()).toEqual(typed);
    },
  );

  it("Given the first percent saved and the second failed, when Continue is pressed again, then only the second (and later ones) is sent", async () => {
    const page = await openWithShares({
      answers: {
        percent: [{ status: 200 }, { status: 503, code: "database_busy" }, { status: 200 }],
      },
    });
    await fillShare(0, "45");
    await fillShare(2, "20");
    await pressContinue();
    await waitFor(() => expect(pageLines()).toMatch(RETRY));

    await pressContinue();

    await atStep3(page);
    expect(page.sets().map((call) => call.path)).toEqual([
      percentPath(LOCKOUT),
      percentPath(SAFE),
      percentPath(SAFE),
    ]);
  });
});

describe("text and styles (B300)", () => {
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

  const attributeWords = (within: Element) =>
    [...within.querySelectorAll("[placeholder], [aria-label], [title], [alt]")].flatMap((element) =>
      ATTRIBUTES.map((name) => element.getAttribute(name)?.trim() ?? "").filter(Boolean),
    );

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

  it("Given the page, then every new word comes from `t()` and every color from a `tokens.css` variable", async () => {
    await openWithShares();
    const shownWords = wordsOnPage();
    const colors = rawColorsOnPage();
    await fillShare(0, "abc");
    await pressContinue();
    const lineWords = wordsOnPage();
    colors.push(...rawColorsOnPage());
    const sources = ["./hooks/use-setup-job-types.ts", "./pages/setup-job-types-page.tsx"].map(
      (file) => readFileSync(new URL(file, import.meta.url), "utf8"),
    );

    const leftovers = [...shownWords, ...lineWords].filter(
      (word) => !known.some((re) => re.test(word)),
    );

    expect(shownWords).toEqual(expect.arrayContaining([HEADER, "Clear", PLACEHOLDER]));
    expect(lineWords).toContain(PERCENT_LINE);
    expect(leftovers).toEqual([]);
    expect(colors).toEqual([]);
    expect(sources.filter((source) => /Tech share|Tech's own|Whole percent/.test(source))).toEqual(
      [],
    );
  });
});
