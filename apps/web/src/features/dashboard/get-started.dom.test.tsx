// Spec: agent-os/specs/2026-12-22-2301-get-started-card (every web line of acceptance.md).
// Design: design/v4/v0-release/web-today-get-started.png (308:3031).
// The whole page with its hooks, inside the shell (its New job drawer), in happy-dom. No network:
// getApi is a fake that answers by route id; the signed in person and the LiveJobs port are fakes.
// Assumed markup: the card is a <section> with the heading "Get started" and one <li> per step;
// places to go are <a href>, the New job drawer is opened by a <button>.
import type { Board, GetStarted, GetStartedStepKey } from "@jovi/shared";
import { getStartedStepKeys, PRODUCT_NAME } from "@jovi/shared";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { board, boardJob } from "../../../test/board.fake";
import { createFakeLiveJobs } from "../../../test/live-jobs.fake";
import { createQueryClient } from "../../query-client";
import { loadNewJob } from "../new-job";
import { AppShell } from "../shell";
import { DashboardPage } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
// Sorts before A.
const EARLIER = "0193b6a0-7c00-7000-8000-000000000009";

const OWNER = [
  "business.manage",
  "team.manage",
  "job.create",
  "job.assign",
  "job.view_all",
  "customer.view",
  "balance.view_all",
  "settlement.manage",
];
const without = (action: string) => OWNER.filter((one) => one !== action);

/** Tuesday 10:00 AM in Chicago (UTC-6). */
const NOW = "2026-12-22T16:00:00Z";
const MINUTE = 60_000;

type Result =
  | { ok: true; value: unknown }
  | { ok: false; status?: number; error: { code: string; message: string } };
type Answer = Result | Promise<Result>;

const api = vi.hoisted(() => ({
  calls: [] as { route: string; input: unknown }[],
  answer: (_route: string, _input: unknown): unknown => undefined,
}));
vi.mock("../../config", () => ({ getConfig: () => ({}) }));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id: string }, input: unknown) => {
      api.calls.push({ route: route.id, input });
      return api.answer(route.id, input);
    },
  }),
}));

const session = vi.hoisted(() => {
  let businesses: Record<string, readonly string[]> = {};
  const listeners = new Set<() => void>();
  return {
    liveJobs: undefined as unknown,
    get: () => businesses,
    set(next: Record<string, readonly string[]>) {
      businesses = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
});
const look = vi.hoisted(() => ({ isNew: false }));
vi.mock("../new-look", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../new-look")>()),
  useIsNewLook: () => look.isNew,
}));
vi.mock("../auth", async () => {
  const { useSyncExternalStore } = await import("react");
  return {
    useBusinesses: () => useSyncExternalStore(session.subscribe, session.get),
    useUserId: () => "user-1",
    getWebAuth: () => ({ liveJobs: session.liveJobs }),
  };
});

const ok = (value: unknown): Result => ({ ok: true, value });
const failed = (code: string, status = 500): Result => ({
  ok: false,
  status,
  error: { code, message: code },
});

/** The API's checklist with these steps done; `show` as the API counts it. */
function checklist(done: readonly GetStartedStepKey[], hidden = false): GetStarted {
  const allDone = done.length === getStartedStepKeys.length;
  return {
    steps: getStartedStepKeys.map((key) => ({ key, done: done.includes(key) })),
    doneCount: done.length,
    allDone,
    hidden,
    show: !hidden && !allDone,
  };
}
const TWO_DONE = ["job_types_and_split", "invite_tech"] as const;
const THREE_DONE = [...TWO_DONE, "create_job"] as const;

/** An answer that comes when the test says so. */
function later() {
  let resolve: (result: Result) => void = () => undefined;
  const promise = new Promise<Result>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** What the fake API holds. Tests change these before or between presses. */
const world = {
  board: (_businessId: string): Answer => ok(board()),
  started: (_businessId: string): Answer => ok(checklist(TWO_DONE)),
  hide: (_businessId: string): Answer => ok(checklist(TWO_DONE, true)),
  anyJob: true,
};
const quietDay = (): Board => board({ day: "2026-12-22", settleUpOn: "2026-12-25" });

type Input = { query?: { businessId?: string }; body?: { businessId?: string } };

function answer(route: string, input: unknown): Answer {
  const asked = input as Input;
  if (route === "getBoard") return world.board(asked.query?.businessId ?? "");
  if (route === "getGetStarted") return world.started(asked.query?.businessId ?? "");
  if (route === "hideGetStarted") return world.hide(asked.body?.businessId ?? "");
  if (route === "searchJobs") {
    return ok({ items: world.anyJob ? [{ id: A }] : [], nextCursor: null, totals: [] });
  }
  if (route === "getCalendar") {
    return ok({ timeZone: "America/Chicago", from: "2026-12-22", days: 1, techs: [], jobs: [] });
  }
  // What the New job drawer asks when it opens.
  if (route === "listJobTypes") return ok({ jobTypes: [] });
  if (route === "getBusinessSplit") return ok({ split: { businessId: A, defaultTechPercent: 35 } });
  return failed("not_found", 404);
}

let host: HTMLElement;
let root: Root;
let client: QueryClient;
let live: ReturnType<typeof createFakeLiveJobs>;
let online = true;
let visibility: DocumentVisibilityState = "visible";

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};
const wait = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
  await settle();
};

async function open(businesses: Record<string, readonly string[]> = { [A]: OWNER }) {
  // Down, so the board polls every 4 s: the checklist must not follow it.
  live = createFakeLiveJobs("down");
  session.liveJobs = live.liveJobs;
  session.set(businesses);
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
/** Leaves Today for another page of the app (the query client stays). */
function leave() {
  act(() => root.unmount());
  root = createRoot(host);
}
/** The page again from nothing (a loop over cases). */
async function openAgain(businesses?: Record<string, readonly string[]>) {
  leave();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  api.calls.length = 0;
  await open(businesses);
}

/** Every piece of text on its own, so words of two elements never join. */
function texts(scope: Element | null | undefined): string[] {
  if (!scope) return [];
  return [...scope.childNodes].flatMap((node) =>
    node.nodeType === 3
      ? [node.textContent?.replace(/\s+/g, " ").trim() ?? ""].filter((one) => one !== "")
      : texts(node as Element),
  );
}
const words = (scope: Element | null | undefined) => texts(scope).join(" ");
const page = () => host.querySelector("main");
const pageWords = () => words(page());
const sectionWith = (heading: string) =>
  [...host.querySelectorAll("main section")].find(
    (one) => words(one.querySelector("h2, h3")) === heading,
  );
const card = () => sectionWith("Get started");
const steps = () => [...(card()?.querySelectorAll("li") ?? [])];
const step = (title: string) => steps().find((one) => texts(one).includes(title));

const controls = (scope: Element | null | undefined) => [
  ...(scope?.querySelectorAll<HTMLElement>("a, button") ?? []),
];
const nameOf = (one: Element) => one.getAttribute("aria-label") ?? words(one);
const control = (scope: Element | null | undefined, name: string) =>
  controls(scope).find((one) => nameOf(one) === name || words(one) === name);
/** Where the step's one link goes. */
const hrefOf = (title: string) => controls(step(title)).map((one) => one.getAttribute("href"));
const drawer = () => document.querySelector<HTMLElement>('[role="dialog"]');
const hide = () => control(card(), "Hide");

const callsOf = (route: string) =>
  api.calls.filter((one) => one.route === route).map((one) => one.input as Input);
const reads = () => callsOf("getGetStarted").length;

const HIDE_FAILED = "Couldn't hide this. Try again.";
const TITLES = ["Job types and split", "Invite a tech", "Create a job", "Close a job", "Settle up"];

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}
async function jobChanges() {
  act(() => live.change());
  // Two changes in a second are one ask at its end.
  await wait(1000);
}
async function setOnline(next: boolean) {
  online = next;
  onlineManager.setOnline(next);
  act(() => {
    window.dispatchEvent(new Event(next ? "online" : "offline"));
  });
  await settle();
}
async function setVisible(next: boolean) {
  visibility = next ? "visible" : "hidden";
  act(() => {
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
  });
  await settle();
}

// The New job form is a file of its own; the shell has it by the time a person presses.
beforeAll(loadNewJob);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  api.calls.length = 0;
  api.answer = answer;
  world.board = () => ok(quietDay());
  world.started = () => ok(checklist(TWO_DONE));
  world.hide = () => ok(checklist(TWO_DONE, true));
  world.anyJob = true;
  sessionStorage.clear();
  online = true;
  onlineManager.setOnline(true);
  visibility = "visible";
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => online);
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("get started card", () => {
  it('Given `show` is true with 2 steps done, when Today opens, then the card says "Get started" and "2 of 5 done", the progress bar is at 2 of 5, and the 5 steps are in the API\'s order', async () => {
    await open();

    const bar = card()?.querySelector('[role="progressbar"]');
    expect(callsOf("getGetStarted")).toEqual([{ query: { businessId: A, steps: "with_address" } }]);
    expect(words(card())).toContain("2 of 5 done");
    expect(bar?.getAttribute("aria-valuenow")).toBe("2");
    expect(bar?.getAttribute("aria-valuemax")).toBe("5");
    expect(steps().map((one) => TITLES.find((title) => texts(one).includes(title)))).toEqual(
      TITLES,
    );
    // Above the day's numbers.
    expect(pageWords().indexOf("Get started")).toBeLessThan(pageWords().indexOf("Jobs today"));
  });

  // B537. Spec: agent-os/specs/2026-12-23-2030-business-keeps-trade
  it('Given the web\'s Today, when it reads get started, then it asks with `steps=with_address`; given 3 steps come, then the card shows 3, "1 of 3 done" and Start on Create a job', async () => {
    const three = ["job_types_and_split", "create_job", "close_job"] as const;
    world.started = () =>
      ok({
        steps: three.map((key) => ({ key, done: key === "job_types_and_split" })),
        doneCount: 1,
        allDone: false,
        hidden: false,
        show: true,
      } satisfies GetStarted);

    await open();

    const starts = steps().filter((one) => texts(one).includes("Start"));
    expect(callsOf("getGetStarted")).toEqual([{ query: { businessId: A, steps: "with_address" } }]);
    expect(steps().map((one) => TITLES.find((title) => texts(one).includes(title)))).toEqual([
      "Job types and split",
      "Create a job",
      "Close a job",
    ]);
    expect(words(card())).toContain("1 of 3 done");
    expect(starts).toEqual([step("Create a job")]);
  });

  it("Given the card shows, then the mascot looks over it, once and in silence; given it is hidden, then he is gone (B545)", async () => {
    const mascots = () => [...document.querySelectorAll('img[src*="mascot-"]')];
    await open();

    expect(mascots()).toHaveLength(1);
    expect(card()?.contains(mascots()[0] ?? null)).toBe(true);
    expect(mascots()[0]?.getAttribute("alt")).toBe("");

    world.started = () => ok({ ...checklist(THREE_DONE), show: false });
    await openAgain();
    expect(mascots()).toHaveLength(0);
  });

  it('Given the first job is not created, then the line says "about 5 minutes"; given it is, then it does not', async () => {
    await open();
    const before = words(card());
    world.started = () => ok(checklist(THREE_DONE));

    await openAgain();

    expect(before).toContain(
      `2 of 5 done · about 5 minutes. Finish these and ${PRODUCT_NAME} runs your day.`,
    );
    expect(words(card())).toContain(`3 of 5 done. Finish these and ${PRODUCT_NAME} runs your day.`);
    expect(words(card())).not.toContain("minutes");
  });

  it('Given a done step, then it is marked done (web: "Done") and opens nothing', async () => {
    await open();

    for (const title of ["Job types and split", "Invite a tech"]) {
      expect(texts(step(title)), title).toContain("Done");
      expect(controls(step(title)), title).toEqual([]);
    }
    for (const title of ["Create a job", "Close a job", "Settle up"]) {
      expect(step(title), title).toBeDefined();
      expect(texts(step(title)), title).not.toContain("Done");
    }
  });

  it("Given open steps, then only the first has Start, and its name also says the step; the later ones open too", async () => {
    await open();

    const starts = steps().filter((one) => texts(one).includes("Start"));
    const start = controls(starts[0]).find((one) => words(one) === "Start");
    expect(starts).toEqual([step("Create a job")]);
    expect(nameOf(start as Element)).toMatch(/Start.*Create a job/);
    for (const title of ["Close a job", "Settle up"]) {
      expect(controls(step(title)).map(nameOf), title).toEqual([title]);
    }
  });

  it("Given the first open step can't be opened by this person, then Start is on the next one they can open", async () => {
    world.started = () => ok(checklist(["job_types_and_split"]));

    await open({ [A]: without("team.manage") });

    const starts = steps().filter((one) => texts(one).includes("Start"));
    expect(starts).toHaveLength(1);
    expect(starts).toEqual([step("Create a job")]);
  });

  it("Given steps done out of order (a job but no invite), then Start is on the first open one", async () => {
    world.started = () => ok(checklist(["job_types_and_split", "create_job"]));

    await open();

    const starts = steps().filter((one) => texts(one).includes("Start"));
    expect(starts).toHaveLength(1);
    expect(starts).toEqual([step("Invite a tech")]);
    expect(texts(step("Create a job"))).toContain("Done");
  });

  it.each([
    ["hidden", checklist(TWO_DONE, true)],
    ["all done", checklist(getStartedStepKeys)],
  ])("Given `show` is false (%s), then there is no card and no gap", async (_case, value) => {
    await open();
    const shown = card();
    const around = shown?.parentElement;
    const withCard = around?.childElementCount ?? 0;
    world.started = () => ok(value);

    await jobChanges();

    expect(shown).toBeDefined();
    expect(card()).toBeUndefined();
    // Nothing is left in its place: an empty box would still take the list's gap.
    expect(around?.childElementCount).toBe(withCard - 1);
  });

  // happy-dom has no layout: this holds the rule that makes it wrap. Look at 390 px in a browser too.
  it("Given a wide web window, then the 5 steps are side by side; given 390 px, then they wrap with nothing cut off", async () => {
    await open();

    const list = steps()[0]?.parentElement;
    const look = `${list?.getAttribute("style") ?? ""} ${list?.className ?? ""}`;
    expect(steps()).toHaveLength(5);
    expect(look).toMatch(/auto-fit|auto-fill|flex-wrap|@min-\[\d+px\]:/);
    // Five columns and their gaps must fit the card's 1062 px, unless a class asks for 5 columns.
    if (!look.includes("grid-cols-5")) {
      const widths = [...look.matchAll(/(\d+)px/g)].map((match) => Number(match[1]));
      expect(widths.filter((width) => width > 200)).toEqual([]);
    }
    expect(card()?.innerHTML).not.toMatch(/\btruncate\b|text-ellipsis|text-overflow/);
  });
});

describe("get started: each step opens its screen", () => {
  // Spec: agent-os/specs/2027-01-01-2230-first-steps-address
  it("Given the business has no address, then its step says why and opens the address in Settings", async () => {
    world.started = () =>
      ok({
        ...checklist(TWO_DONE),
        steps: [{ key: "add_address", done: false }, ...checklist(TWO_DONE).steps],
      });

    await open();

    expect(hrefOf("Business address")).toEqual(["/settings?edit=address"]);
    expect(words(card())).toContain("Customer emails are sent only with it");
  });

  it("Given Get started's first step, then it opens `/settings/job-types`, not setup; invite opens `/setup/invite` with this business's id", async () => {
    world.started = () => ok(checklist([]));

    await open();

    expect(hrefOf("Job types and split")).toEqual(["/settings/job-types"]);
    expect(hrefOf("Invite a tech")).toEqual([`/setup/invite?businessId=${A}`]);
  });

  it.each([
    ["the next step", TWO_DONE],
    ["a later step", []],
  ])(
    "Given the web, when create a job is pressed (%s), then the New job drawer opens",
    async (_case, done) => {
      world.started = () => ok(checklist(done));
      await open();
      const before = drawer();

      await press(controls(step("Create a job"))[0]);

      expect(before).toBeNull();
      expect(words(drawer()?.querySelector("h2"))).toBe("New job");
    },
  );

  it("Given Settings would show another business than the card's, then the step has no button", async () => {
    world.started = () => ok(checklist([]));

    await open({ [EARLIER]: ["business.manage"], [A]: OWNER });

    expect(callsOf("getGetStarted")[0]?.query?.businessId).toBe(A);
    expect(step("Job types and split")).toBeDefined();
    expect(controls(step("Job types and split"))).toEqual([]);
  });

  it("Given the web, when close a job or settle up is pressed, then `/jobs` or `/money` opens", async () => {
    await open();

    expect(hrefOf("Close a job")).toEqual(["/jobs"]);
    expect(hrefOf("Settle up")).toEqual(["/money"]);
  });
});

describe("get started: loading and failure", () => {
  it("Given the checklist is loading, then the board shows as usual and nothing stands in the card's place", async () => {
    const read = later();
    world.started = () => read.promise;
    await open();
    const loading = pageWords();
    const states = host.querySelectorAll('main [role="status"]').length;

    read.resolve(ok(checklist(TWO_DONE)));
    await settle();

    expect(loading).toContain("Good morning");
    expect(loading).toContain("Today's jobs");
    expect(loading).not.toMatch(/Get started|Loading/);
    expect(states).toBe(0);
    expect(card()).toBeDefined();
  });

  it("Given the first checklist read fails, then the board shows as usual, with no card and no error text", async () => {
    world.started = () => failed("internal");

    await open();

    expect(reads()).toBe(1);
    expect(card()).toBeUndefined();
    expect(pageWords()).toContain("Today's jobs");
    expect(pageWords()).not.toMatch(/couldn.t|try again|went wrong/i);
  });

  it("Given a card on screen, when a later read fails, then the card stays as it was", async () => {
    await open();
    const before = words(card());
    const asked = reads();
    world.started = () => failed("internal");

    await jobChanges();

    expect(reads()).toBeGreaterThan(asked);
    expect(before).toContain("2 of 5 done");
    expect(words(card())).toBe(before);
    expect(pageWords()).not.toContain("Couldn't refresh");
  });

  it("Given the board is loading or failed on the web, then its own state shows, without the card", async () => {
    const read = later();
    world.board = () => read.promise;
    await open();
    const loading = { state: words(host.querySelector('main [role="status"]')), card: card() };
    read.resolve(failed("internal"));
    await settle();
    const broken = { text: pageWords(), card: card() };
    world.board = () => ok(quietDay());

    await press(control(page(), "Try again"));

    expect(loading.state).toContain("Loading");
    expect(loading.card).toBeUndefined();
    expect(broken.text).toMatch(/couldn.t load/i);
    expect(broken.card).toBeUndefined();
    // The card was only waiting for a board.
    expect(card()).toBeDefined();
  });
});

describe("get started: Hide", () => {
  it("Given the card, when Hide is pressed, then `hideGetStarted` is sent for that business and the card goes on success", async () => {
    const answered = later();
    world.hide = () => answered.promise;
    await open();

    await press(hide());
    const waiting = card();
    answered.resolve(ok(checklist(TWO_DONE, true)));
    await settle();

    expect(callsOf("hideGetStarted")).toEqual([{ body: { businessId: A } }]);
    expect(waiting).toBeDefined();
    expect(card()).toBeUndefined();
  });

  it("Given Hide is on its way, when it is pressed again, then nothing more is sent", async () => {
    world.hide = () => new Promise<Result>(() => undefined);
    await open();
    await press(hide());

    await press(hide());

    expect(callsOf("hideGetStarted")).toHaveLength(1);
  });

  it("Given Hide is pressed twice at once, then one call is sent", async () => {
    world.hide = () => new Promise<Result>(() => undefined);
    await open();
    const button = hide();

    act(() => {
      button?.click();
      button?.click();
    });
    await settle();

    expect(callsOf("hideGetStarted")).toHaveLength(1);
  });

  it.each(["Hide fails", "the person is offline"])(
    'Given %s, then the card stays, says "Couldn\'t hide this. Try again.", Hide works again, and nothing is sent later on its own',
    async (why) => {
      const offline = why === "the person is offline";
      world.hide = () => (offline ? failed("service_unavailable", 503) : failed("internal"));
      // The page's own client: it makes an offline write fail at once (B604).
      client = createQueryClient();
      await open();
      if (offline) await setOnline(false);

      await press(hide());
      const said = words(card());
      world.hide = () => ok(checklist(TWO_DONE, true));
      if (offline) await setOnline(true);
      await wait(2 * MINUTE);
      const sent = callsOf("hideGetStarted").length;
      const kept = card();
      await press(hide());

      expect(said).toContain(HIDE_FAILED);
      expect(sent).toBe(1);
      expect(kept).toBeDefined();
      expect(callsOf("hideGetStarted")).toHaveLength(2);
      expect(card()).toBeUndefined();
    },
  );

  it("Given a read that started before Hide, when it answers after, then the card does not come back", async () => {
    await open();
    const late = later();
    world.started = () => late.promise;
    await jobChanges();
    const asked = reads();

    await press(hide());
    const gone = card();
    late.resolve(ok(checklist(TWO_DONE)));
    await settle();

    expect(asked).toBeGreaterThan(1);
    expect(callsOf("hideGetStarted")).toHaveLength(1);
    expect(gone).toBeUndefined();
    expect(card()).toBeUndefined();
  });
});

describe("get started: refresh", () => {
  it.each([
    ["a job change comes in", () => act(() => live.change())],
    // What the New job drawer does once the job is saved (features/new-job/hooks/use-new-job.ts).
    [
      "a job is created",
      () => act(() => void client.invalidateQueries({ queryKey: ["dashboard"] })),
    ],
  ])(
    "Given the web, when %s, then the checklist is read again and the step shows as done",
    async (_case, happens) => {
      await open();
      const before = texts(step("Create a job"));
      world.started = () => ok(checklist(THREE_DONE));

      happens();
      await settle();

      expect(before).toContain("Start");
      expect(texts(step("Create a job"))).toContain("Done");
      expect(words(card())).toContain("3 of 5 done");
    },
  );

  it("Given the owner comes back from a step's screen, then the checklist is read again", async () => {
    world.started = () => ok(checklist(["job_types_and_split"]));
    await open();
    const before = { reads: reads(), words: words(card()) };
    world.started = () => ok(checklist(TWO_DONE));

    leave();
    await open();

    expect(before.words).toContain("1 of 5 done");
    expect(reads()).toBe(before.reads + 1);
    expect(words(card())).toContain("2 of 5 done");
  });

  it("Given the card stays on screen, then it is read every 60 s, never while the tab is hidden", async () => {
    await open();
    const first = reads();
    await wait(MINUTE - 2000);
    const early = reads();
    await wait(3000);
    const minute = reads();
    await setVisible(false);

    await wait(5 * MINUTE);

    expect(first).toBe(1);
    expect(early).toBe(1);
    expect(minute).toBe(2);
    expect(reads()).toBe(2);
    await setVisible(true);
    expect(reads()).toBe(3);
  });

  it("Given the last open step gets done, when the checklist is read, then the card goes", async () => {
    world.started = () => ok(checklist(getStartedStepKeys.slice(0, 4)));
    await open();
    const before = words(card());
    world.started = () => ok(checklist(getStartedStepKeys));

    await wait(MINUTE);

    expect(before).toContain("4 of 5 done");
    expect(card()).toBeUndefined();
  });

  it("Given `show` is false, then it is not asked again during that visit", async () => {
    world.started = () => ok(checklist(TWO_DONE, true));
    await open();

    await wait(3 * MINUTE);
    await jobChanges();
    await setVisible(false);
    await setVisible(true);

    expect(reads()).toBe(1);
  });
});

describe("get started: new owner home", () => {
  // Changed by 2026-12-23-2100-empty-states (B559): Today keeps its frame, with or without the card.
  it('Given no job at all and the card shows, then all of Today is under it, its schedule has "Your first job goes here" with New job, and the header line ends "Let\'s set up your business."', async () => {
    world.anyJob = false;
    await open();
    const schedule = sectionWith("Today's jobs");
    const text = pageWords();

    await press(control(schedule, "New job"));

    expect(words(schedule)).toContain("Your first job goes here");
    expect(texts(page())).toContain("Tuesday, December 22. Let's set up your business.");
    const order = ["Get started", "Jobs today", "Today's jobs", "Your first job goes here"];
    const at = order.map((part) => text.indexOf(part));
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((one, two) => one - two));
    expect(text).not.toContain("Here is your day");
    expect(words(drawer()?.querySelector("h2"))).toBe("New job");
  });

  it("Given no job at all and the card is hidden, then Today stays with the way to the first job", async () => {
    world.anyJob = false;
    await open();

    await press(hide());

    const schedule = sectionWith("Today's jobs");
    expect(words(schedule)).toContain("Your first job goes here");
    expect(control(schedule, "New job")).toBeDefined();
    expect(texts(page())).toContain("Tuesday, December 22. Here is your day.");
  });
});

describe("get started: permissions", () => {
  it("Given a person without `business.manage` in the business, then the checklist is not asked and no card shows", async () => {
    await open();
    const owner = { reads: reads(), card: card() };

    await openAgain({ [A]: without("business.manage"), [B]: OWNER });

    expect(owner.reads).toBe(1);
    expect(owner.card).toBeDefined();
    expect(callsOf("getBoard")[0]?.query?.businessId).toBe(A);
    expect(reads()).toBe(0);
    expect(card()).toBeUndefined();
  });

  it.each([
    ["team.manage", "Invite a tech"],
    ["job.create", "Create a job"],
    ["balance.view_all", "Settle up"],
  ])(
    "Given a step whose permission the person lacks (%s), then the step shows without a button or link",
    async (action, title) => {
      world.started = () => ok(checklist(["job_types_and_split"]));
      await open();
      const allowed = controls(step(title)).length;

      await openAgain({ [A]: without(action) });

      expect(allowed).toBeGreaterThan(0);
      expect(step(title)).toBeDefined();
      expect(controls(step(title))).toEqual([]);
    },
  );

  it.each([
    ["the New job drawer", "job.create", "Create a job"],
    ["Money", "balance.view_all", "Settle up"],
  ])(
    "Given %s works in another business on the web, then that step has no button or link",
    async (_place, action, title) => {
      await open({ [EARLIER]: [action], [A]: OWNER });

      expect(callsOf("getGetStarted")[0]?.query?.businessId).toBe(A);
      expect(step(title)).toBeDefined();
      expect(controls(step(title))).toEqual([]);
      expect(controls(step("Close a job")).length).toBeGreaterThan(0);
    },
  );

  it.each([
    ["permission_denied", 403],
    ["no_business", 403],
    ["not_found", 404],
  ])(
    "Given a %s (%i) on a read or on Hide, then the card goes and is not asked again during that visit",
    async (code, status) => {
      // The app's own client: it would try a failed read three more times.
      client = new QueryClient();
      await open();
      const shown = card();
      world.started = () => failed(code, status);
      await jobChanges();
      const afterRead = { card: card(), reads: reads() };
      await wait(3 * MINUTE);
      await jobChanges();
      const readLater = reads();
      const firstVisit = { ...afterRead, later: readLater };

      world.started = () => ok(checklist(TWO_DONE));
      world.hide = () => failed(code, status);
      await openAgain();
      const shownAgain = card();
      const before = reads();
      await press(hide());
      const afterHide = { card: card(), text: pageWords() };
      await wait(3 * MINUTE);

      expect(shown).toBeDefined();
      expect(firstVisit).toEqual({ card: undefined, reads: 2, later: 2 });
      expect(shownAgain).toBeDefined();
      expect(afterHide.card).toBeUndefined();
      expect(afterHide.text).not.toContain(HIDE_FAILED);
      expect(card()).toBeUndefined();
      expect(reads()).toBe(before);
    },
  );

  describe("Given the web's business changes from A to B, then nothing of A's card shows on B, and A's late read or Hide answer changes only A", () => {
    const toB = async () => {
      act(() => session.set({ [B]: OWNER }));
      await settle();
    };
    beforeEach(() => {
      world.started = (id) => ok(checklist(id === A ? TWO_DONE : THREE_DONE));
    });

    it("A's late read", async () => {
      const late = later();
      world.started = (id) => (id === A ? late.promise : ok(checklist(THREE_DONE)));
      await open();
      await toB();
      const ofB = words(card());

      late.resolve(ok(checklist(TWO_DONE)));
      await settle();

      expect(ofB).toContain("3 of 5 done");
      expect(words(card())).toBe(ofB);
    });

    it("B's read is still on its way", async () => {
      world.started = (id) =>
        id === A ? ok(checklist(TWO_DONE)) : new Promise<Result>(() => undefined);
      await open();
      const ofA = words(card());

      await toB();

      expect(ofA).toContain("2 of 5 done");
      expect(callsOf("getGetStarted").at(-1)?.query?.businessId).toBe(B);
      expect(card()).toBeUndefined();
    });

    it.each([
      ["succeeds", ok(checklist(TWO_DONE, true))],
      ["fails", failed("internal")],
      ["is refused", failed("permission_denied", 403)],
    ])("A's Hide answer %s late", async (_case, result) => {
      const late = later();
      world.hide = (id) => (id === A ? late.promise : ok(checklist(THREE_DONE, true)));
      await open();
      await press(hide());
      await toB();

      late.resolve(result);
      await settle();
      const ofB = words(card());
      await press(hide());

      expect(ofB).toContain("3 of 5 done");
      expect(ofB).not.toContain(HIDE_FAILED);
      expect(callsOf("hideGetStarted").map((one) => one.body?.businessId)).toEqual([A, B]);
      expect(card()).toBeUndefined();
    });

    it("A's Hide failed before the change", async () => {
      world.hide = () => failed("internal");
      await open();
      await press(hide());
      const ofA = words(card());

      await toB();

      expect(ofA).toContain(HIDE_FAILED);
      expect(words(card())).toContain("3 of 5 done");
      expect(words(card())).not.toContain(HIDE_FAILED);
    });
  });

  it("Given a board with jobs, then the card shows above it and the board is as usual", async () => {
    world.board = () =>
      ok(board({ day: "2026-12-22", openNow: [boardJob({ customerName: "Kevin Brooks" })] }));

    await open();

    expect(card()).toBeDefined();
    expect(sectionWith("Today's jobs")).toBeDefined();
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look ("Getting around the web", B950)
describe("Get started in the new look", () => {
  beforeEach(() => {
    look.isNew = true;
  });
  afterEach(() => {
    look.isNew = false;
  });

  it("Given a business with a job, then it is one line: how many are done, the next step with Start, and Hide", async () => {
    world.started = () => ok(checklist(THREE_DONE));
    await open();

    expect(steps()).toHaveLength(0);
    expect(words(card())).toContain("3 of 5 done. Next: Close a job");
    expect(control(card(), "Start: Close a job")?.getAttribute("href")).toBe("/jobs");
    await press(hide());
    expect(callsOf("hideGetStarted")).toHaveLength(1);
    expect(card()).toBeUndefined();
  });

  it("Given Hide fails, then the line says so and stays", async () => {
    world.started = () => ok(checklist(THREE_DONE));
    world.hide = () => failed("internal");
    await open();
    await press(hide());

    expect(words(card())).toContain(HIDE_FAILED);
  });

  it("Given no job yet, then it is the day's card with every step", async () => {
    world.started = () => ok(checklist(TWO_DONE));
    await open();

    expect(steps()).toHaveLength(TITLES.length);
  });
});
