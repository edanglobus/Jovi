// Spec: agent-os/specs/2026-12-20-1926-web-new-owner-home (New owner home, Text and styles,
// Permissions), changed by 2026-12-22-2001-web-today-v4: a quiet day shows Today with its calm lines,
// no "No activity today" frame. Design: dashboard-home-new-owner.png (223:12290). The page inside the
// shell, with its hooks, in happy-dom. No network: getApi is a fake that answers by route id;
// the LiveJobs port is the fake from test/ and stays down, so the board polls every 4 s.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Board } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { board, boardJob } from "../../../../test/board.fake";
import { createFakeLiveJobs } from "../../../../test/live-jobs.fake";
import { loadNewJob } from "../../new-job";
import { AppShell } from "../../shell";
import { DashboardPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
// Sorts before A: the first business with `job.create` when it holds it.
const EARLIER = "0193b6a0-7c00-7000-8000-000000000009";

const OWNER = ["job.create", "job.assign", "job.view_all", "customer.view", "balance.view_all"];

type Result =
  | { ok: true; value: unknown }
  | { ok: false; error: { code: string; message: string } };

const api = vi.hoisted(() => ({
  calls: [] as { route: string; input: unknown }[],
  answer: (_route: string, _input: unknown): unknown => undefined,
}));
vi.mock("../../../config", () => ({ getConfig: () => ({}) }));
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id: string }, input: unknown) => {
      api.calls.push({ route: route.id, input });
      return api.answer(route.id, input);
    },
  }),
}));

const session = vi.hoisted(() => ({
  businesses: {} as Record<string, readonly string[]>,
  liveJobs: undefined as unknown,
}));
vi.mock("../../auth", () => ({
  useBusinesses: () => session.businesses,
  useUserId: () => "user-1",
  getWebAuth: () => ({ liveJobs: session.liveJobs }),
}));

const failed = (code: string): Result => ({ ok: false, error: { code, message: code } });
const ok = (value: unknown): Result => ({ ok: true, value });

/** A job of the business on another day (the search's row; only its presence matters here). */
const someJob = { id: "0193b6a0-7c00-7000-8000-0000000000f1", businessId: A, number: 1001 };

/** What the fake API answers. Tests change these before rendering. */
const world = {
  board: (): Board => board(),
  search: (): Result | Promise<Result> => ok({ items: [], nextCursor: null, totals: [] }),
};

function answer(route: string): Result | Promise<Result> {
  if (route === "getBoard") return ok(world.board());
  if (route === "searchJobs") return world.search();
  // What the New job drawer asks when it opens.
  if (route === "listJobTypes") return ok({ jobTypes: [] });
  if (route === "getBusinessSplit") return ok({ split: { businessId: A, defaultTechPercent: 35 } });
  if (route === "getCalendar") {
    return ok({ timeZone: "America/Chicago", from: "2026-12-20", days: 1, techs: [], jobs: [] });
  }
  return failed("not_found");
}

let host: HTMLElement;
let root: Root;
let client: QueryClient;

const settle = async (ms = 5) => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  }
};

async function show(businesses: Record<string, readonly string[]> = { [A]: OWNER }) {
  session.businesses = businesses;
  session.liveJobs = createFakeLiveJobs("down").liveJobs;
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <AppShell pathname="/" businesses={businesses as never}>
          <DashboardPage />
        </AppShell>
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const clean = (node: Element | null | undefined) =>
  node?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const pageText = () => clean(host.querySelector("main"));
const buttonIn = (scope: Element | null, name: string) =>
  [...(scope?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find(
    (one) => clean(one) === name,
  );
/** The page of a day with nothing on it: Today with one calm line in each empty card. */
function expectCalmToday(text = pageText(), why?: string) {
  expect(text, why).toContain("Today's jobs");
  expect(text, why).toContain("No jobs today");
  expect(text, why).not.toContain("Your first job goes here");
}
/** In the schedule; the page's title line has its own New job. */
const createFirstJob = () => buttonIn(card() ?? null, "New job");
const drawer = () => document.querySelector<HTMLElement>('[role="dialog"]');
const asked = (route: string) => api.calls.filter((one) => one.route === route);

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

/** The schedule's `<section>`, with the way to the first job. */
const card = () =>
  [...host.querySelectorAll("main section")].find((one) =>
    clean(one).includes("Your first job goes here"),
  );

// The New job form is a file of its own; the shell has it by the time a person presses.
beforeAll(loadNewJob);

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  vi.setSystemTime(new Date("2026-12-20T15:00:00Z"));
  api.calls = [];
  api.answer = answer;
  world.board = () => board();
  world.search = () => ok({ items: [], nextCursor: null, totals: [] });
  sessionStorage.clear();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("New owner home", () => {
  // Changed by 2026-12-23-2100-empty-states (B559): the empty home keeps Today's frame.
  it('Given an owner with `job.create` whose board is empty, no tech owes and `POST /v1/jobs/search` (only the business id, `limit` 1) answers no jobs, when `/` shows, then all of Today shows, and the schedule says "Your first job goes here" with one button "New job"', async () => {
    await show();

    const text = pageText();
    for (const part of ["Jobs today", "Booked", "Collected", "Your techs"]) {
      expect(text).toContain(part);
    }
    expect(clean(card())).toContain("Today's jobs");
    expect(clean(card())).toContain("When a customer calls, add the job and send it to a tech.");
    expect(card()?.querySelectorAll("button")).toHaveLength(1);
    expect(text).not.toContain("No jobs today");
  });

  it('Given the new owner home, when "New job" in the schedule is pressed, then the New job drawer opens, the same one the sidebar\'s "New job" opens', async () => {
    await show();
    await press(createFirstJob());
    const fromCard = clean(drawer()?.querySelector("h2"));
    const rows = () =>
      [...(drawer()?.querySelectorAll("[data-field]") ?? [])].map((one) =>
        one.getAttribute("data-field"),
      );
    const rowsFromCard = rows();
    await press(buttonIn(drawer(), "Cancel"));

    await press(buttonIn(host, "New job"));

    expect(fromCard).toBe("New job");
    expect(rowsFromCard).toEqual([
      "phone",
      "customerName",
      "address",
      "jobTypeId",
      "when",
      "who",
      "quotedPriceCents",
      "notes",
    ]);
    expect(clean(drawer()?.querySelector("h2"))).toBe(fromCard);
    expect(rows()).toEqual(rowsFromCard);
  });

  it("Given the board has a job today, when `/` shows, then the jobs search is not asked and the board shows as today", async () => {
    world.board = () => board({ today: [boardJob({ scheduledAt: "2026-12-20T22:00:00Z" })] });

    await show();
    await settle(1000);

    expect(asked("searchJobs")).toHaveLength(0);
    expect(pageText()).toContain("Collected");
    expect(pageText()).toContain("Today's jobs");
    expect(createFirstJob()).toBeUndefined();
  });

  it('Given the board is empty and the jobs search answers one job (another day or closed), when `/` shows, then Today shows with its calm lines and no "New job" button', async () => {
    world.search = () => ok({ items: [someJob], nextCursor: null, totals: [] });

    await show();

    expect(asked("searchJobs").length).toBeGreaterThan(0);
    expectCalmToday();
    expect(createFirstJob()).toBeUndefined();
  });

  it("Given the board is empty and the jobs search is still pending or failed, when `/` shows, then Today shows with its calm lines, no error and no button", async () => {
    const views: { search: string; text: string; button: boolean; asked: number }[] = [];
    const answers: Record<string, () => Result | Promise<Result>> = {
      pending: () => new Promise<Result>(() => undefined),
      failed: () => failed("internal"),
    };
    for (const [search, reply] of Object.entries(answers)) {
      world.search = reply;
      client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

      await show();

      views.push({
        search,
        text: pageText(),
        button: createFirstJob() !== undefined,
        asked: asked("searchJobs").length,
      });
      api.calls = [];
      act(() => root.unmount());
      root = createRoot(host);
    }

    for (const view of views) {
      expectCalmToday(view.text, view.search);
      expect(view.text, view.search).not.toContain("couldn't load");
      expect(view.button, view.search).toBe(false);
      expect(view.asked, view.search).toBeGreaterThan(0);
    }
  });

  it("Given the new owner home and a job made for tomorrow, when the board is asked again, then the jobs search is asked again and Today shows with its calm lines", async () => {
    await show();
    const before = asked("searchJobs").length;
    const hadButton = createFirstJob() !== undefined;
    world.search = () => ok({ items: [someJob], nextCursor: null, totals: [] });

    await settle(1000);

    expect(hadButton).toBe(true);
    expect(asked("searchJobs").length).toBeGreaterThan(before);
    expectCalmToday();
    expect(createFirstJob()).toBeUndefined();
  });

  it("Given a tech owes and no job exists, when `/` shows, then the board shows as today, not the new owner home", async () => {
    world.board = () =>
      board({
        totals: {
          jobs: 0,
          done: 0,
          inProgress: 0,
          bookedCents: 0,
          techsOweCents: 5000,
          leftCents: null,
        },
      });

    await show();

    expect(pageText()).toContain("Techs owe you");
    expect(pageText()).not.toContain("Your first job goes here");
    expect(createFirstJob()).toBeUndefined();
  });
});

describe("New owner home text and styles", () => {
  it("Given the new owner home, then every word comes from `t()` and every color from a `tokens.css` variable", async () => {
    const words = [
      "Your first job goes here",
      "When a customer calls, add the job and send it to a tech.",
      "Open the calendar and press a free time to add a job.",
    ];
    const here = join(process.cwd(), "src/features/dashboard");
    const sources = readdirSync(here, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
      .map((file) => readFileSync(join(here, file), "utf8"));
    const en = readFileSync(join(process.cwd(), "src/i18n/en.ts"), "utf8");

    await show();

    const section = card();
    const styles = [section, ...(section?.querySelectorAll("*") ?? [])]
      .map((one) => one?.getAttribute("style") ?? "")
      .join(";");
    expect(section).toBeDefined();
    for (const word of words) {
      expect(en, word).toContain(`"${word}"`);
      expect(
        sources.some((source) => source.includes(`"${word}"`)),
        word,
      ).toBe(false);
    }
    expect(styles).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  });
});

describe("New owner home permissions", () => {
  it('Given an owner whose dashboard business lacks `job.create`, when the board is empty and no job exists, then Today shows with its calm lines and no "New job" button', async () => {
    await show({ [A]: ["job.view_all", "balance.view_all"] });

    expectCalmToday();
    expect(createFirstJob()).toBeUndefined();
  });

  it("Given two businesses where the drawer's business (first with `job.create`) is not the dashboard's, when the board is empty and no job exists, then no \"New job\" button shows", async () => {
    await show({ [EARLIER]: ["job.create"], [A]: OWNER });

    expectCalmToday();
    expect(createFirstJob()).toBeUndefined();
  });

  it("Given business A on the dashboard, when the jobs search is asked, then its body has only A's id and `limit` 1", async () => {
    await show({ [A]: OWNER, [B]: OWNER });

    const bodies = asked("searchJobs").map((one) => (one.input as { body?: unknown }).body);
    expect(bodies.length).toBeGreaterThan(0);
    for (const body of bodies) expect(body).toEqual({ businessId: A, limit: 1 });
  });
});
