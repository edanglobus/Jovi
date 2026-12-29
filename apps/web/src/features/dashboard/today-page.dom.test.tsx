// Spec: agent-os/specs/2026-12-22-2001-web-today-v4 (every line but "Money opens by URL", which is
// in features/money/money-url.dom.test.tsx). Design: design/v4/ux-review/web-today.png.
// The whole page with its hooks in happy-dom. No network: getApi is a fake that answers by route
// id; the signed in person and the LiveJobs port are fakes.
// Assumed markup: the title is the page's <h1>, the subtitle a <p> in its header; each card is a
// <section> with its heading (<h2> or <h3>) and one <li> per row; links are <a href>; a Call link
// is named "Call Mike" (its words or aria-label); the Assign drawer is the calendar's
// (`role="dialog"`, a `<button data-tech>` per tech) and Tech busy is `role="alertdialog"`.
import type {
  Board,
  Calendar,
  CalendarJob,
  FreeTech,
  FreeTechs,
  TodayItem,
  TodayTech,
} from "@jovi/shared";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { board, boardJob } from "../../../test/board.fake";
import { dimmed, isShared, PANEL, roomIn } from "../../../test/jobs-page.fake";
import { createFakeLiveJobs } from "../../../test/live-jobs.fake";
import { stubWindowWidth } from "../../../test/match-media.fake";
import { loadMessagePlace, Messages, NewJobOpener } from "../ui";
import { DashboardPage } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
// Sorts before A.
const EARLIER = "0193b6a0-7c00-7000-8000-000000000009";
const DANI = "0193b6a0-7c00-7000-8000-0000000000d1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000d2";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000d3";
const GONE = "0193b6a0-7c00-7000-8000-0000000000d4";

const OWNER = [
  "job.create",
  "job.assign",
  "job.view_all",
  "customer.view",
  "balance.view_own",
  "balance.view_all",
  "settlement.manage",
  "team.manage",
];

/** Tuesday 10:00 AM in Chicago (UTC-6). */
const NOW = "2026-12-22T16:00:00Z";
const ago = (minutes: number) =>
  new Date(Date.parse(NOW) - minutes * 60_000).toISOString().replace(".000Z", "Z");

type Input = {
  params?: { jobId?: string };
  query?: { businessId?: string; from?: string; days?: number };
  body?: { businessId?: string; techId?: string; allowOverlap?: boolean };
};
type Result =
  | { ok: true; value: unknown }
  | { ok: false; status?: number; error: { code: string; message: string } };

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

// A job number is built, never written, so the raw hex color check skips it.
const jobNumber = (n: number) => `#${n}`;

const today = (parts: Partial<Board> = {}): Board =>
  board({ day: "2026-12-22", settleUpOn: "2026-12-25", ...parts });

const needing = (needsYou: TodayItem[], count = needsYou.length): Board =>
  today({ needsYou, needsYouCount: count });

let ids = 0;
const calendarJob = (parts: Partial<CalendarJob> = {}): CalendarJob => {
  ids += 1;
  return {
    id: `0193b6a0-7c00-7000-8000-${String(ids).padStart(12, "c")}`,
    status: "accepted",
    urgent: false,
    techId: null,
    jobType: { name: "Lockout", icon: "key" },
    address: "1 Main St",
    start: "2026-12-22T21:00:00Z",
    minutes: 60,
    quotedPriceCents: null,
    offeredTo: 0,
    customerName: null,
    lateSince: null,
    techPhone: null,
    ...parts,
  };
};

const freeTech = (id: string, name: string, parts: Partial<FreeTech> = {}): FreeTech => ({
  id,
  name,
  current: false,
  overlapMinutes: 0,
  freeFrom: null,
  freeUntil: null,
  jobsThatDay: 0,
  clashes: [],
  ...parts,
});

const todayTech = (id: string, name: string, parts: Partial<TodayTech> = {}): TodayTech => ({
  id,
  name,
  phone: null,
  available: true,
  now: null,
  freeUntil: null,
  ...parts,
});

/** Kevin Brooks's car key job: today 3:00 PM in Chicago, no tech. */
const kevin = (parts: Parameters<typeof boardJob>[0] = {}) =>
  boardJob({
    customerName: "Kevin Brooks",
    jobType: { name: "Car key", icon: "car" },
    scheduledAt: "2026-12-22T21:00:00Z",
    since: ago(30),
    ...parts,
  });

const lateItem = (techPhone: string | null): TodayItem => ({
  reason: "late",
  job: boardJob({
    customerName: "James Carter",
    jobType: { name: "Rekey", icon: "key" },
    status: "accepted",
    techId: MIKE,
    techName: "Mike",
    scheduledAt: ago(41),
  }),
  lateSince: ago(41),
  techPhone,
});
const noTechItem = (job = kevin()): TodayItem => ({ reason: "no_tech", job });
const notClosedItem = (
  parts: { jobs?: number; sinceDay?: string; techName?: string | null } = {},
): TodayItem => ({
  reason: "not_closed",
  job: boardJob({ status: "arrived", techId: MIKE, techName: "Mike" }),
  jobs: 2,
  sinceDay: "2026-12-21",
  techName: "Mike",
  ...parts,
});
const questionItem = (): TodayItem => ({
  reason: "question",
  job: boardJob({
    customerName: "Sarah Miller",
    status: "done",
    techId: DANI,
    techName: "Dani",
  }),
  techName: "Dani",
  askedAt: ago(100),
});
const balanceItem = (
  balanceCents = -31000,
  settledAt: string | null = "2026-12-19T02:00:00Z",
): TodayItem => ({
  reason: "balance",
  techId: DANI,
  techName: "Dani",
  balanceCents,
  jobs: 6,
  settledAt,
});

/** What the fake API holds. Tests change these before or between presses. */
const world = {
  board: (_businessId: string): Result | Promise<Result> => ok(today()),
  /** The calendar jobs of one day; a day not named has none. */
  days: {} as Record<string, CalendarJob[]>,
  calendar: null as ((from: string) => Result | Promise<Result>) | null,
  free: [] as FreeTech[],
  assign: (_input: Input): Result | Promise<Result> => ok({ job: {} }),
  anyJob: true,
  search: null as (() => Result) | null,
  /** The person's own login (B483); null: the API has none, so no name. */
  login: null as (() => Result | Promise<Result>) | null,
};

function calendarOf(from: string): Result {
  const value: Calendar = {
    timeZone: "America/Chicago",
    from,
    days: 1,
    techs: [
      { id: CARLOS, name: "Carlos" },
      { id: DANI, name: "Dani" },
      { id: MIKE, name: "Mike" },
      // An erased tech with a job that day: the real API answers an empty name.
      { id: GONE, name: "" },
    ],
    jobs: world.days[from] ?? [],
  };
  return ok(value);
}

function answer(route: string, input: unknown): Result | Promise<Result> {
  const asked = input as Input;
  if (route === "getBoard") return world.board(asked.query?.businessId ?? "");
  if (route === "getCalendar") {
    const from = asked.query?.from ?? "";
    return world.calendar ? world.calendar(from) : calendarOf(from);
  }
  if (route === "getFreeTechs") {
    const jobId = asked.params?.jobId ?? "";
    const held = Object.values(world.days)
      .flat()
      .find((one) => one.id === jobId);
    const value: FreeTechs = {
      jobId,
      timeZone: "America/Chicago",
      start: held?.start ?? NOW,
      minutes: 60,
      techs: world.free,
      job: { number: 1001, customerName: "Kevin Brooks", quotedPriceCents: null, offeredTo: 0 },
    };
    return ok(value);
  }
  if (route === "assignJob") return world.assign(asked);
  if (route === "searchJobs") {
    if (world.search) return world.search();
    return ok({ items: world.anyJob ? [{ id: A }] : [], nextCursor: null, totals: [] });
  }
  return otherAnswer(route);
}
const otherAnswer = (route: string): Result | Promise<Result> =>
  route === "getMyLogin" && world.login ? world.login() : failed("not_found", 404);

let host: HTMLElement;
let root: Root;
let online = true;
let live: ReturnType<typeof createFakeLiveJobs>;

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
  live = createFakeLiveJobs("live");
  session.liveJobs = live.liveJobs;
  session.set(businesses);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Messages>
          <NewJobOpener value={() => undefined}>
            <DashboardPage />
          </NewJobOpener>
        </Messages>
      </QueryClientProvider>,
    ),
  );
  await settle();
}
/** The page again from nothing (a loop over cases). */
async function openAgain(businesses?: Record<string, readonly string[]>) {
  act(() => root.unmount());
  root = createRoot(host);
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
const pageWords = () => words(host);
const title = () => words(host.querySelector("h1"));
/** The value and the line after a label of the day line. */
const stat = (label: string) => {
  const all = texts(host);
  const at = all.indexOf(label);
  return at === -1 ? null : all.slice(at + 1, at + 3);
};

const card = (name: string) =>
  [...host.querySelectorAll("section")].find((one) =>
    words(one.querySelector("h2, h3")).startsWith(name),
  );
/** A step of the day holds its own rows, so it is not one itself. */
const rows = (name: string) =>
  [...(card(name)?.querySelectorAll("li") ?? [])].filter((one) => !one.querySelector("h3"));
/** The steps of Today's jobs, each with the first words of its rows. */
const steps = () =>
  [...(card(JOBS)?.querySelectorAll("h3") ?? [])].map((head) => [
    texts(head).slice(0, 2).join(" "),
    ...[...(head.closest("li")?.querySelectorAll("li") ?? [])].map(
      (one) => texts(one).find((text) => !/\d [AP]M$|^Dec /.test(text)) ?? "",
    ),
  ]);
const row = (name: string, text: string) => rows(name).find((one) => words(one).includes(text));
const NEEDS = "Needs you";
const TECHS = "Your techs";
const JOBS = "Today's jobs";

const nameOf = (one: Element) => one.getAttribute("aria-label") ?? words(one);
/** What sits at a row's end; the title that opens the job is in today-job.dom.test.tsx. */
const controls = (scope: Element | null | undefined) =>
  [...(scope?.querySelectorAll<HTMLElement>("a, button") ?? [])].filter((one) => !one.closest("p"));
/** A link or button by its words or its name. */
const control = (scope: Element | null | undefined, name: string) =>
  controls(scope).find((one) => nameOf(one) === name || words(one) === name);
const hrefOf = (one: Element | undefined) => one?.getAttribute("href");

// A message (Toast) is a `dialog` too, so by the panel's width.
const drawer = () => document.querySelector<HTMLElement>('[role="dialog"][class*="w-[560px]"]');
const busy = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
const techRow = (id: string) =>
  drawer()?.querySelector<HTMLElement>(`[data-tech="${id}"]`) ?? undefined;
const callsOf = (route: string) =>
  api.calls.filter((one) => one.route === route).map((one) => one.input as Input);

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}
const pressAssign = () => press(control(row(JOBS, "Kevin Brooks"), "Assign"));

/** Kevin's job on the board and on the calendar of its own day. */
function kevinWaits(parts: Parameters<typeof boardJob>[0] = {}, day = "2026-12-22") {
  const job = kevin(parts);
  world.board = () => ok(needing([noTechItem(job)]));
  world.days[day] = [
    calendarJob({
      id: job.id,
      status: "new",
      jobType: job.jobType,
      start: job.scheduledAt ?? job.since,
    }),
  ];
  world.free = [freeTech(CARLOS, "Carlos"), freeTech(DANI, "Dani")];
  return job;
}

// The place of the messages loads with the first one: ready before the clock is a fake.
beforeAll(loadMessagePlace);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  ids = 0;
  api.calls.length = 0;
  api.answer = answer;
  world.board = () => ok(today());
  world.days = {};
  world.calendar = null;
  world.free = [];
  world.assign = () => ok({ job: {} });
  world.anyJob = true;
  world.search = null;
  world.login = null;
  online = true;
  onlineManager.setOnline(true);
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => online);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("today header and the day in one line", () => {
  it.each([
    ["11:59 AM", "2026-12-22T17:59:00Z", "Good morning"],
    ["12:00 PM", "2026-12-22T18:00:00Z", "Good afternoon"],
    ["4:59 PM", "2026-12-22T22:59:00Z", "Good afternoon"],
    ["5:00 PM", "2026-12-22T23:00:00Z", "Good evening"],
  ])(
    'Given a board at %s, then the title is "Good morning" before 12:00, "Good afternoon" before 17:00 and "Good evening" after, by the business time zone, with no name',
    async (_clock, at, greeting) => {
      vi.setSystemTime(new Date(at));

      await open();

      expect(title()).toBe(greeting);
    },
  );

  it('Given a board, then the subtitle is the board\'s own day: "Tuesday, December 22. Here is your day."', async () => {
    // Already Wednesday in UTC, still Tuesday for the business.
    vi.setSystemTime(new Date("2026-12-23T05:30:00Z"));

    await open();

    expect(texts(host)).toContain("Tuesday, December 22. Here is your day.");
  });

  it('Given no board yet, or a failed first read, then the title is "Today"', async () => {
    world.board = () => new Promise<Result>(() => undefined);
    await open();
    const loading = title();
    world.board = () => failed("internal");

    await openAgain();

    expect(loading).toBe("Today");
    expect(title()).toBe("Today");
  });

  it("Given totals, then one card shows Jobs today with done and in progress, Booked with its job count, Collected (`revenueCents`) with the jobs done today, and Techs owe you with the settle-up day", async () => {
    const done = { status: "done", techId: MIKE, techName: "Mike" } as const;
    world.board = () =>
      ok(
        today({
          totals: {
            jobs: 4,
            done: 1,
            inProgress: 2,
            bookedCents: 89550,
            techsOweCents: 41650,
            leftCents: null,
          },
          revenueCents: 24025,
          // Two done today (one started yesterday, so not in totals), one canceled.
          closed: [
            boardJob({ ...done, amountCents: 14025 }),
            boardJob({ ...done, amountCents: 10000 }),
            boardJob({ status: "canceled" }),
          ],
        }),
      );

    await open();

    expect(stat("Jobs today")).toEqual(["4", "1 done, 2 in progress"]);
    expect(stat("Booked")).toEqual(["$895.50", "from 4 jobs"]);
    expect(stat("Collected")).toEqual(["$240.25", "from 2 jobs"]);
    expect(stat("Techs owe you")).toEqual(["$416.50", "Settle-up day is Friday"]);
    const inOneCard = [...host.querySelectorAll("*")].some((one) => {
      const all = texts(one);
      return all[0] === "Jobs today" && all.includes("Techs owe you") && !all.includes(NEEDS);
    });
    expect(inOneCard).toBe(true);
  });

  it('Given today is the settle-up day, then the line says "Settle-up day is today"', async () => {
    const totals = {
      jobs: 0,
      done: 0,
      inProgress: 0,
      bookedCents: 0,
      techsOweCents: 41650,
      leftCents: null,
    };
    world.board = () => ok(today({ totals, settleUpOn: "2026-12-22" }));

    await open();

    expect(stat("Techs owe you")?.[1]).toBe("Settle-up day is today");
  });

  it("Given `techsOweCents` is null, then Techs owe you is not shown; given 0, then it shows $0.00", async () => {
    const totals = { jobs: 1, done: 0, inProgress: 0, bookedCents: 5050, leftCents: null };
    world.board = () => ok(today({ totals: { ...totals, techsOweCents: null } }));
    await open();
    const hidden = { booked: stat("Booked")?.[0], owe: stat("Techs owe you") };
    world.board = () => ok(today({ totals: { ...totals, techsOweCents: 0 } }));

    await openAgain();

    expect(hidden).toEqual({ booked: "$50.50", owe: null });
    expect(stat("Techs owe you")?.[0]).toBe("$0.00");
  });
});

describe("today needs you", () => {
  it("Given rows of all five reasons, then a late job and one with no tech stand at their step and the others in Needs you, each with its title, line and one button", async () => {
    world.board = () =>
      ok(
        needing([
          lateItem("+15551112222"),
          noTechItem(),
          notClosedItem(),
          questionItem(),
          balanceItem(),
        ]),
      );

    await open();

    const shown = [...rows(JOBS), ...rows(NEEDS)];
    const expected = [
      ["Kevin Brooks · Car key", "3:00 PM", "Assign"],
      ["James Carter · Rekey", "Mike is 41 min late", "Call Mike"],
      ["2 jobs not closed", "From yesterday · Mike", "See all"],
      ["Dani has a question", "Sarah Miller · Lockout", "Review"],
      ["Dani owes $310.00", "6 jobs since Fri, Dec 18", "Settle up"],
    ];
    expect(steps()).toEqual([
      ["Needs a tech 1", "Kevin Brooks · Car key"],
      ["Accepted 1", "James Carter · Rekey"],
    ]);
    expect(shown).toHaveLength(5);
    for (const [at, [heading = "", line = "", button = ""]] of expected.entries()) {
      expect(words(shown[at]), heading).toContain(heading);
      expect(words(shown[at]), heading).toContain(line);
      expect(controls(shown[at]), heading).toHaveLength(1);
      expect(control(shown[at], button), heading).toBeDefined();
    }
  });

  it("Given rows with the same button, then each button's name also has its row's title", async () => {
    world.board = () => ok(needing([noTechItem(), notClosedItem(), questionItem(), balanceItem()]));

    await open();

    expect([...rows(JOBS), ...rows(NEEDS)].flatMap(controls).map(nameOf)).toEqual([
      "Assign: Kevin Brooks · Car key",
      "See all: 2 jobs not closed",
      "Review: Dani has a question",
      "Settle up: Dani owes $310.00",
    ]);
  });

  it('Given a removed tech, then their late job and Your techs say "Removed person"', async () => {
    const late = lateItem("+15551112222");
    if (late.reason === "late") late.job.techName = "";
    world.board = () =>
      ok(today({ needsYou: [late], needsYouCount: 1, techs: [todayTech(GONE, "")] }));

    await open();

    expect(words(card(JOBS))).toContain("Removed person is 41 min late");
    expect(words(card(TECHS))).toContain("Removed person");
  });

  it("Given a late tech with a long name, then the button has only the first name, as the Jobs table, so it fits a phone", async () => {
    const item = lateItem("+15551112222");
    if (item.reason !== "late") throw new Error("Not a late item");
    const techName = "Bartholomew Montgomery-Featherstonehaugh";
    world.board = () => ok(needing([{ ...item, job: { ...item.job, techName } }]));

    await open();

    expect(controls(row(JOBS, "James Carter")).map(words)).toEqual(["Call Bartholomew"]);
  });

  it('Given a late job, then the line says who and how long ("Mike is 41 min late") and Call is a `tel:` link; given no phone, then the row has no button', async () => {
    world.board = () => ok(needing([lateItem("+15551112222")]));
    await open();
    const withPhone = row(JOBS, "James Carter");
    const line = words(withPhone);
    const call = control(withPhone, "Call Mike");
    const callTag = call?.tagName;
    const callHref = hrefOf(call);
    world.board = () => ok(needing([lateItem(null)]));

    await openAgain();

    expect(line).toContain("Mike is 41 min late");
    expect(callTag).toBe("A");
    expect(callHref).toBe("tel:+15551112222");
    expect(words(row(JOBS, "James Carter"))).toContain("Mike is 41 min late");
    expect(controls(row(JOBS, "James Carter"))).toEqual([]);
  });

  it("Given a no tech job of today, then its row has its time; of another day, its day too; with no set time, how long it waits", async () => {
    world.board = () =>
      ok(
        needing([
          noTechItem(kevin({ customerName: "Today Person" })),
          noTechItem(kevin({ customerName: "Later Person", scheduledAt: "2026-12-26T21:00:00Z" })),
          noTechItem(kevin({ customerName: "Now Person", scheduledAt: null, since: ago(12) })),
        ]),
      );

    await open();

    const ofToday = words(row(JOBS, "Today Person"));
    const later = words(row(JOBS, "Later Person"));
    const waiting = words(row(JOBS, "Now Person"));
    expect(ofToday).toContain("3:00 PM");
    expect(ofToday).not.toContain("Dec 22");
    expect(later).toContain("Dec 26");
    expect(later).toContain("3:00 PM");
    expect(waiting).toContain("Waiting 12 min");
  });

  it("Given a no tech job that is urgent or offered to 2 techs, then its line says so", async () => {
    world.board = () =>
      ok(
        needing([
          noTechItem(kevin({ customerName: "Urgent Person", urgent: true })),
          noTechItem(kevin({ customerName: "Offered Person", status: "offered", offeredTo: 2 })),
        ]),
      );

    await open();

    expect(words(row(JOBS, "Urgent Person")).replace("Urgent Person", "")).toMatch(/urgent/i);
    expect(words(row(JOBS, "Urgent Person"))).not.toMatch(/offered/i);
    expect(words(row(JOBS, "Offered Person"))).toMatch(/offered to 2 techs/i);
    expect(words(row(JOBS, "Offered Person"))).not.toMatch(/urgent/i);
  });

  // Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481, B482).
  it('Given a job with no tech, then it stands at Needs a tech; with 2 techs asked, at Waiting for an answer, and its line says "offered to 2 techs"', async () => {
    const asked = kevin({ customerName: "Offered Person", status: "offered", offeredTo: 2 });
    world.board = () => ok(needing([noTechItem(), noTechItem(asked)]));

    await open();

    expect(steps()).toEqual([
      ["Needs a tech 1", "Kevin Brooks · Car key"],
      ["Waiting for an answer 1", "Offered Person · Car key"],
    ]);
    expect(words(row(JOBS, "Kevin Brooks"))).not.toMatch(/offered/i);
    expect(words(row(JOBS, "Offered Person"))).toContain("offered to 2 techs");
  });

  /** Mike left 4 h 46 min ago; the API calls it late after 60 minutes on the way. */
  const onTheWay = (scheduledAt: string | null, lateSince = ago(286)): TodayItem => {
    const item = lateItem("+15551112222");
    if (item.reason !== "late") throw new Error("Not a late item");
    const job = { ...item.job, status: "on_the_way" as const, scheduledAt, since: ago(600) };
    return { ...item, job, lateSince };
  };

  it('Given a job on the way for 4 h 46 min whose start is later, then its line says "Mike · On the way for 4 h 46 min"', async () => {
    world.board = () => ok(needing([onTheWay("2026-12-22T21:00:00Z")]));

    await open();

    expect(words(row(JOBS, "James Carter"))).toContain("Mike · On the way for 4 h 46 min");
    expect(words(row(JOBS, "James Carter"))).not.toContain("late");
  });

  it("Given a job on the way for over 60 minutes before its start, when Today shows, then its row has the Call button", async () => {
    world.board = () => ok(needing([onTheWay("2026-12-22T21:00:00Z")]));

    await open();

    expect(hrefOf(control(row(JOBS, "James Carter"), "Call Mike"))).toBe("tel:+15551112222");
  });

  it("Given a job on the way past its start, or with no set time, then the line says how late, as before", async () => {
    world.board = () => ok(needing([onTheWay(ago(30))]));
    await open();
    const past = words(row(JOBS, "James Carter"));
    world.board = () => ok(needing([onTheWay(null)]));

    await openAgain();

    expect(past).toContain("Mike is 30 min late");
    expect(words(row(JOBS, "James Carter"))).toContain("Mike is 4 h 46 min late");
  });

  it.each([
    [120, "Mike is 2 h late"],
    [24 * 60 + 5, "Mike is 1 day late"],
    [3 * 24 * 60, "Mike is 3 days late"],
  ])(
    "Given a job %i min past its start, then the line says it as the Jobs table does: %s",
    async (minutes, line) => {
      world.board = () => ok(needing([onTheWay(ago(minutes), ago(minutes))]));

      await open();

      expect(words(row(JOBS, "James Carter"))).toContain(line);
    },
  );

  it("Given a no tech job, when Assign is pressed, then the Assign drawer opens on Today with the techs free at its time", async () => {
    const job = kevinWaits();
    await open();

    await pressAssign();

    expect(words(drawer()?.querySelector("h2"))).toBe("Car key");
    expect(words(drawer())).toContain("Today, 3:00–4:00 PM");
    expect(techRow(CARLOS)).toBeDefined();
    expect(techRow(DANI)).toBeDefined();
    expect(callsOf("getFreeTechs")).toEqual([
      { params: { jobId: job.id }, query: { businessId: A } },
    ]);
    expect(title()).toBe("Good morning");
  });

  it.each([
    ["planned for Saturday", { scheduledAt: "2026-12-26T21:00:00Z" }, "2026-12-26"],
    // 11:30 PM on Dec 20 in Chicago, already Dec 21 in UTC: the business's day counts.
    [
      "made on Sunday, no set time",
      { scheduledAt: null, since: "2026-12-21T05:30:00Z" },
      "2026-12-20",
    ],
  ])(
    "Given a no tech job of another day (%s), when Assign is pressed, then the drawer opens for it too",
    async (_case, parts, day) => {
      const job = kevinWaits(parts, day);
      await open();

      await pressAssign();

      expect(callsOf("getCalendar").some((one) => one.query?.from === day)).toBe(true);
      expect(words(drawer()?.querySelector("h2"))).toBe("Car key");
      expect(techRow(CARLOS)).toBeDefined();
      expect(callsOf("getFreeTechs").at(-1)?.params?.jobId).toBe(job.id);
    },
  );

  it("Given the drawer, when a tech is assigned, then one call goes out, the drawer closes and Today is read again at once", async () => {
    const job = kevinWaits();
    await open();
    await pressAssign();
    await press(techRow(CARLOS));
    const before = callsOf("getBoard").length;
    world.board = () => ok(needing([]));

    await press(control(drawer(), "Assign to Carlos"));

    expect(callsOf("assignJob")).toEqual([
      { params: { jobId: job.id }, body: { businessId: A, techId: CARLOS, allowOverlap: false } },
    ]);
    expect(drawer()).toBeNull();
    // The live poll is 60 s away, so only the saved assign asked again.
    expect(callsOf("getBoard").length).toBeGreaterThan(before);
    expect(row(JOBS, "Kevin Brooks")).toBeUndefined();
  });

  // Spec: agent-os/specs/2026-12-27-0140-web-getting-around (After Assign).
  it("Given a tech was assigned, then a message says who got the job, and Change opens the list to move it", async () => {
    const message = () => document.querySelector('[aria-label="Messages"]');
    kevinWaits();
    await open();
    await pressAssign();
    await press(techRow(CARLOS));
    await press(control(drawer(), "Assign to Carlos"));
    const said = words(message());

    // The day still holds the job as before: Change must not offer Assign again.
    await press(
      [...(message()?.querySelectorAll("button") ?? [])].find((one) => words(one) === "Change"),
    );
    await press(techRow(DANI));

    expect(said).toContain("sent to Carlos");
    expect(control(drawer(), "Move to Dani")).toBeDefined();
  });

  it('Given the picked tech is busy, then the Tech busy check shows, and only "anyway" sends `allowOverlap`', async () => {
    kevinWaits();
    const clash = calendarJob({ techId: MIKE, start: "2026-12-22T21:30:00Z" });
    world.days["2026-12-22"]?.push(clash);
    world.free = [
      freeTech(CARLOS, "Carlos"),
      freeTech(MIKE, "Mike", {
        overlapMinutes: 30,
        clashes: [{ jobId: clash.id, start: clash.start, minutes: 60 }],
      }),
    ];
    world.assign = (input) =>
      input.body?.allowOverlap ? ok({ job: {} }) : failed("tech_busy", 409);
    await open();
    await pressAssign();
    await press(techRow(MIKE));

    await press(control(drawer(), "Assign to Mike"));
    const check = words(busy());
    await press(control(busy(), "Assign to Mike anyway"));

    expect(check).toContain("Mike is busy then");
    expect(callsOf("assignJob").map((one) => one.body?.allowOverlap)).toEqual([false, true]);
    expect(busy()).toBeNull();
    expect(drawer()).toBeNull();
  });

  // Spec: agent-os/specs/2026-12-22-2306-removed-person-assign (B466)
  it('Given a no tech job on Today and a free tech whose name the API answers as "", when Assign is pressed and they are picked, then the row reads "Removed person" and the button "Assign to Removed person"', async () => {
    kevinWaits();
    world.free = [freeTech(GONE, "")];
    await open();
    await pressAssign();

    await press(techRow(GONE));

    expect(words(techRow(GONE))).toContain("Removed person");
    expect(control(drawer(), "Assign to Removed person")).toBeDefined();
  });

  it("Given the job can't be read, then the drawer's place says the job couldn't open, with Try again", async () => {
    const day = "2026-12-26";
    kevinWaits({ scheduledAt: "2026-12-26T21:00:00Z" }, day);
    world.calendar = (from) => (from === day ? failed("internal") : calendarOf(from));
    await open();

    await pressAssign();
    const said = words(drawer());
    world.calendar = null;
    await press(control(drawer(), "Try again"));

    expect(said).toMatch(/couldn.t open/i);
    expect(words(drawer()?.querySelector("h2"))).toBe("Car key");
    expect(techRow(CARLOS)).toBeDefined();
  });

  it("Given the job's day answers without it (someone closed it), then the same couldn't open view shows", async () => {
    kevinWaits();
    world.days = {};
    await open();

    await pressAssign();

    expect(words(drawer())).toMatch(/couldn.t open/i);
    expect(control(drawer(), "Try again")).toBeDefined();
    expect(callsOf("getFreeTechs")).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-23-1720-web-rest-in-side-panel (B470).
  it("Given Today 1200 px or wider, when Assign is pressed, then the shared panel is beside the page, which keeps its room, also while the job loads or can't be read", async () => {
    stubWindowWidth(1200);
    const look = () => ({
      shared: isShared(document.querySelector(PANEL)),
      dimmed: dimmed() !== null,
      room: roomIn(host) !== undefined,
    });
    kevinWaits();
    let answerDay: (result: Result) => void = () => undefined;
    world.calendar = () => new Promise<Result>((resolve) => (answerDay = resolve));
    await open();
    const before = look();

    await pressAssign();
    const loading = look();
    answerDay(failed("internal"));
    await settle();
    const refused = look();
    world.calendar = null;
    await press(control(document.querySelector(PANEL), "Try again"));
    const ready = look();
    await press(control(document.querySelector(PANEL), "Cancel"));

    const beside = { shared: true, dimmed: false, room: true };
    expect(before).toEqual({ shared: false, dimmed: false, room: false });
    expect([loading, refused, ready]).toEqual([beside, beside, beside]);
    expect(look()).toEqual(before);
  });

  it("Given Assign is open on Today, when Cancel is pressed, then the focus is back on the button that opened it", async () => {
    kevinWaits();
    await open();
    const assign = control(host, "Assign: Kevin Brooks · Car key") ?? control(host, "Assign");
    assign?.focus();
    await press(assign);
    // The loading panel gives its place to the job's: the focus is there a frame later.
    await vi.waitFor(async () => {
      await settle();
      expect(drawer()?.contains(document.activeElement)).toBe(true);
    });

    await press(control(drawer(), "Cancel"));
    await settle();

    expect(drawer()).toBeNull();
    expect(document.activeElement).toBe(assign);
  });

  it("Given Assign was closed on Today while it was sent, when it fails, then a line on Today names the job until Assign is pressed on it again", async () => {
    kevinWaits();
    let answer: (result: Result) => void = () => undefined;
    world.assign = () =>
      new Promise((resolve) => {
        answer = resolve;
      });
    await open();
    await pressAssign();
    await press(techRow(CARLOS));
    await press(control(drawer(), "Assign to Carlos"));
    await press(control(drawer(), "Cancel"));

    answer(failed("tech_busy", 409));
    await settle();
    const late = words(host);
    await pressAssign();

    expect(late).toContain(`Couldn't assign Car key · #${1001}`);
    expect(late).toContain("The tech has another job then.");
    expect(words(host)).not.toContain("Couldn't assign");
  });

  it("Given the drawer was closed, when Assign is pressed again, then it opens again", async () => {
    kevinWaits();
    await open();
    await pressAssign();
    await press(control(drawer(), "Cancel"));
    const closed = drawer() === null;

    await pressAssign();

    expect(closed).toBe(true);
    expect(techRow(CARLOS)).toBeDefined();
  });

  it("Given jobs not closed, then the title counts them, the line says since when and names the tech only when there is one, and See all goes to `/jobs`", async () => {
    world.board = () => ok(needing([notClosedItem()]));
    await open();
    const two = words(row(NEEDS, "2 jobs not closed"));
    const all = hrefOf(control(rows(NEEDS)[0], "See all"));
    world.board = () =>
      ok(needing([notClosedItem({ jobs: 1, sinceDay: "2026-12-18", techName: null })]));

    await openAgain();

    expect(two).toContain("From yesterday · Mike");
    expect(all).toBe("/jobs");
    const one = words(row(NEEDS, "1 job not closed"));
    expect(one).toContain("Dec 18");
    expect(one).not.toContain("Mike");
    expect(one).not.toContain("·");
  });

  it("Given a question, when Review is pressed, then `/money?questions=open` opens (the drawer: money-url.dom.test.tsx)", async () => {
    world.board = () => ok(needing([questionItem()]));

    await open();

    const review = control(row(NEEDS, "Dani has a question"), "Review");
    expect(review?.tagName).toBe("A");
    expect(hrefOf(review)).toBe(`/money?questions=open&business=${A}`);
  });

  it('Given a balance below zero, then the row says "Dani owes $310.00"; above zero, "You owe Dani $310.00"; with jobs since the last settle-up, or no date when there was none', async () => {
    world.board = () => ok(needing([balanceItem(-31000)]));
    await open();
    const owes = words(rows(NEEDS)[0]);
    world.board = () => ok(needing([balanceItem(31000, null)]));

    await openAgain();

    // Settled 2026-12-19T02:00Z: still Friday the 18th for the business.
    expect(owes).toContain("Dani owes $310.00");
    expect(owes).toContain("6 jobs since Fri, Dec 18");
    const youOwe = words(rows(NEEDS)[0]);
    expect(youOwe).toContain("You owe Dani $310.00");
    expect(youOwe).toContain("6 jobs");
    expect(youOwe).not.toMatch(/since|null|Dec/);
  });

  it("Given a balance row, when Settle up is pressed, then `/money?settle=<techId>` opens and nothing is sent (the confirm step: money-url.dom.test.tsx)", async () => {
    world.board = () => ok(needing([balanceItem()]));

    await open();

    const settleUp = control(row(NEEDS, "Dani owes"), "Settle up");
    expect(settleUp?.tagName).toBe("A");
    expect(hrefOf(settleUp)).toBe(`/money?settle=${DANI}&business=${A}`);
    expect(callsOf("closeSettlement")).toEqual([]);
  });

  it("Given nothing waits beside the day's jobs, then there is no Needs you card", async () => {
    world.board = () => ok(needing([lateItem("+15551112222"), noTechItem()]));

    await open();

    expect(card(NEEDS)).toBeUndefined();
    expect(rows(JOBS)).toHaveLength(2);
  });

  it("Given late jobs, then the band of Today's jobs counts them, a tech on the way in time not as late; with none late, no such line", async () => {
    world.board = () =>
      ok(needing([lateItem("+15551112222"), onTheWay("2026-12-22T21:00:00Z"), noTechItem()]));
    await open();
    const some = words(card(JOBS));
    world.board = () => ok(needing([noTechItem()]));

    await openAgain();

    expect(some).toContain("1 is late");
    expect(words(card(JOBS))).not.toContain("late");
  });

  it("Given `needsYouCount` above the listed rows, then a last line says how many more", async () => {
    world.board = () => ok(needing([noTechItem(), balanceItem()], 52));
    await open();
    const last = texts(card(NEEDS)).at(-1) ?? "";
    world.board = () => ok(needing([noTechItem(), balanceItem()], 2));

    await openAgain();

    expect(last).toMatch(/\b50 more\b/);
    expect(rows(NEEDS).length).toBeGreaterThan(0);
    expect(words(card(NEEDS))).not.toMatch(/\bmore\b/);
  });
});

// Spec: agent-os/specs/2026-12-24-0935-unpaid-needs-you (B590). The row the API sends beside its rows.
describe("today needs you: unpaid invoices", () => {
  const waiting = (invoices: number, totalCents = 81500, parts: Partial<Board> = {}) =>
    today({ unpaid: { invoices, totalCents }, ...parts });
  const lineOf = (scope: Element | undefined, text: string) =>
    [...(scope?.querySelectorAll("p") ?? [])].find((one) => words(one).includes(text));

  it('Given 2 waiting invoices of $815.00, then Needs you has "2 jobs not paid" over "$815.00 · for over a week"', async () => {
    world.board = () => ok(waiting(2));

    await open();

    expect(texts(rows(NEEDS)[0]).slice(0, 2)).toEqual([
      "2 jobs not paid",
      "$815.00 · for over a week",
    ]);
  });

  it("Given jobs closed with no price yet (B933), then no amount is said", async () => {
    world.board = () => ok(waiting(1, 0));

    await open();

    expect(texts(rows(NEEDS)[0]).slice(0, 2)).toEqual(["1 job not paid", "For over a week"]);
  });

  it('Given 1 waiting invoice, then the title is "1 job not paid"', async () => {
    world.board = () => ok(waiting(1));

    await open();

    expect(texts(rows(NEEDS)[0])[0]).toBe("1 job not paid");
  });

  it("Given late, not closed and balance rows too, then the unpaid row is the last one, and its line is not amber", async () => {
    const needsYou = [lateItem("+15551112222"), notClosedItem(), balanceItem()];
    world.board = () => ok(waiting(2, 81500, { needsYou, needsYouCount: 3 }));

    await open();

    const shown = rows(NEEDS);
    const AMBER = "text-status-warning";
    expect(shown.map((one) => texts(one)[0])).toEqual([
      "2 jobs not closed",
      "Dani owes $310.00",
      "2 jobs not paid",
    ]);
    expect(lineOf(rows(JOBS)[0], "late")?.className).toContain(AMBER);
    expect(lineOf(shown[2], "for over a week")?.className).not.toContain(AMBER);
  });

  it('Given the row, then its button is "Review", named "Review: 2 jobs not paid", and opens `/jobs?view=unpaid`', async () => {
    world.board = () => ok(waiting(2));

    await open();

    const buttons = controls(row(NEEDS, "2 jobs not paid"));
    expect(buttons.map((one) => [words(one), nameOf(one), hrefOf(one)])).toEqual([
      ["Review", "Review: 2 jobs not paid", "/jobs?view=unpaid"],
    ]);
  });

  it("Given `unpaid` is null, then there is no such row", async () => {
    world.board = () => ok(waiting(2));
    await open();
    const withInvoices = rows(NEEDS).length;
    world.board = () => ok(today({ unpaid: null }));

    await openAgain();

    expect(withInvoices).toBe(1);
    expect(words(card(NEEDS))).not.toMatch(/unpaid/i);
  });

  it('Given nothing else needs the owner, then the card shows the row and not "Nothing needs you right now"', async () => {
    world.board = () => ok(waiting(2));

    await open();

    expect(words(card(NEEDS))).toContain("2 jobs not paid");
    expect(words(card(NEEDS))).not.toContain("Nothing needs you right now");
  });

  it('Given more rows than the API lists, then the unpaid row shows and "3 more" counts only the API\'s rows', async () => {
    const needsYou = [noTechItem(), balanceItem()];
    world.board = () => ok(waiting(2, 81500, { needsYou, needsYouCount: 5 }));

    await open();

    expect(row(NEEDS, "2 jobs not paid")).toBeDefined();
    expect(texts(card(NEEDS)).filter((one) => /\bmore\b/.test(one))).toEqual(["3 more"]);
  });

  it("Given a day with no jobs and a waiting invoice, then the board is not empty and no first job is offered", async () => {
    world.anyJob = false;
    world.board = () => ok(waiting(1));

    await open();

    expect(words(card(JOBS))).toContain("No jobs today");
    expect(pageWords()).not.toContain("Your first job goes here");
  });
});

describe("today your techs", () => {
  const onJob = (status: "accepted" | "on_the_way" | "arrived") => ({
    job: boardJob({ status, customerName: "Sarah Miller", techId: DANI, techName: "Dani" }),
    start: "2026-12-22T15:30:00Z",
  });

  it('Given a tech with a job now, then the line is "At", "On the way to" or "Due at" (arrived, on the way, accepted) with the customer and job type', async () => {
    world.board = () =>
      ok(
        today({
          techs: [
            // Off, but on a job: the job wins over "Not taking jobs".
            todayTech(CARLOS, "Carlos", { now: onJob("arrived"), available: false }),
            todayTech(DANI, "Dani", { now: onJob("on_the_way") }),
            todayTech(MIKE, "Mike", { now: onJob("accepted") }),
          ],
        }),
      );

    await open();

    expect(words(row(TECHS, "Carlos"))).toContain("At Sarah Miller, Lockout");
    expect(words(row(TECHS, "Carlos"))).not.toContain("Not taking jobs");
    expect(words(row(TECHS, "Dani"))).toContain("On the way to Sarah Miller, Lockout");
    expect(words(row(TECHS, "Mike"))).toContain("Due at Sarah Miller, Lockout");
  });

  it('Given a free tech, then the line is "Free until 1:30 PM", or "Free now" with no next job', async () => {
    world.board = () =>
      ok(
        today({
          techs: [
            todayTech(CARLOS, "Carlos", { freeUntil: "2026-12-22T19:30:00Z" }),
            todayTech(MIKE, "Mike"),
          ],
        }),
      );

    await open();

    expect(words(row(TECHS, "Carlos"))).toContain("Free until 1:30 PM");
    expect(words(row(TECHS, "Mike"))).toContain("Free now");
  });

  it("Given a tech who is off today, then the line says until when", async () => {
    world.board = () =>
      ok(today({ techs: [todayTech(DANI, "Dani", { available: false, offUntil: "2027-01-02" })] }));

    await open();

    expect(words(row(TECHS, "Dani"))).toContain("Off through Jan 2");
  });

  it('Given a tech who is not available and has no job now, then the line is "Not taking jobs", never free', async () => {
    const techs = [
      todayTech(CARLOS, "Carlos", { available: false, freeUntil: "2026-12-22T19:30:00Z" }),
      todayTech(MIKE, "Mike", { available: false }),
    ];
    world.board = () => ok(today({ techs }));

    await open();

    for (const name of ["Carlos", "Mike"]) {
      expect(words(row(TECHS, name)), name).toContain("Not taking jobs");
      expect(words(row(TECHS, name)), name).not.toMatch(/free/i);
    }
  });

  it("Given a phone, then Call is a `tel:` link named with the tech; given none, then no Call", async () => {
    const techs = [
      todayTech(DANI, "Dani", { phone: "+15551113333" }),
      todayTech(MIKE, "Mike", { phone: null }),
    ];
    world.board = () => ok(today({ techs }));

    await open();

    const call = controls(row(TECHS, "Dani")).find((one) => nameOf(one) === "Call Dani");
    expect(call?.tagName).toBe("A");
    expect(hrefOf(call)).toBe("tel:+15551113333");
    expect(row(TECHS, "Mike")).toBeDefined();
    expect(controls(row(TECHS, "Mike"))).toEqual([]);
  });

  it('Given no techs, then the card says "No techs yet" with a link to `/team`', async () => {
    await open();

    expect(words(card(TECHS))).toContain("No techs yet");
    expect(controls(card(TECHS)).map(hrefOf)).toEqual(["/team"]);
  });
});

describe("today's schedule", () => {
  /** One job on the board and on today's calendar. */
  function planned(
    shared: Pick<CalendarJob, "status" | "techId" | "start" | "plannedStart">,
    parts: { board?: Parameters<typeof boardJob>[0]; quoted?: number | null } = {},
  ) {
    const job = boardJob({ ...parts.board, status: shared.status, techId: shared.techId });
    const block = calendarJob({
      ...shared,
      id: job.id,
      jobType: job.jobType,
      quotedPriceCents: parts.quoted ?? null,
    });
    return { job, block };
  }
  function hold(list: ReturnType<typeof planned>[]) {
    const jobs = list.map((one) => one.job);
    world.board = () =>
      ok(
        today({
          openNow: jobs.filter((one) => one.status !== "done"),
          closed: jobs.filter((one) => one.status === "done"),
        }),
      );
    world.days["2026-12-22"] = list.map((one) => one.block);
  }

  it("Given today's jobs, then they stand by step, the done ones last, each with its time, customer and job type, tech and price", async () => {
    hold([
      planned(
        { status: "done", techId: MIKE, start: "2026-12-22T15:00:00Z" },
        {
          board: {
            customerName: "James Carter",
            techName: "Mike",
            jobType: { name: "Rekey", icon: "key" },
            amountCents: 24000,
          },
        },
      ),
      planned(
        { status: "arrived", techId: DANI, start: "2026-12-22T16:30:00Z" },
        { board: { customerName: "Sarah Miller", techName: "Dani" }, quoted: 18500 },
      ),
      planned(
        { status: "new", techId: null, start: "2026-12-22T21:00:00Z" },
        {
          board: { customerName: "Kevin Brooks", jobType: { name: "Car key", icon: "car" } },
          quoted: 15000,
        },
      ),
    ]);

    await open();

    expect(callsOf("getCalendar")[0]?.query).toMatchObject({
      businessId: A,
      from: "2026-12-22",
      days: 1,
    });
    const expected = [
      ["3:00 PM", "Kevin Brooks · Car key", "$150.00"],
      ["10:30 AM", "Sarah Miller · Lockout", "Dani", "$185.00"],
      ["9:00 AM", "James Carter · Rekey", "Mike", "$240.00"],
    ];
    expect(steps().map(([head]) => head)).toEqual(["Needs a tech 1", "Arrived 1", "Done 1"]);
    expect(rows(JOBS)).toHaveLength(3);
    for (const [at, parts] of expected.entries()) {
      for (const part of parts) expect(words(rows(JOBS)[at]), part).toContain(part);
    }
  });

  // Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481).
  // Spec: agent-os/specs/2026-12-25-2100-closed-early-near-addresses (B627)
  it("Given a job done today that was planned for a later day, then its row says that day", async () => {
    hold([
      planned({
        status: "done",
        techId: MIKE,
        start: "2026-12-22T15:00:00Z",
        plannedStart: "2026-12-27T15:00:00Z",
      }),
    ]);

    await open();

    expect(rows(JOBS).map(words)).toEqual([expect.stringContaining("Originally Dec 27")]);
  });

  // Spec: agent-os/specs/2026-12-27-2350-dashboard-and-insights
  it("Given a job at every step, then the steps show in the order a job goes through them, each with what it means; one with no job doesn't show", async () => {
    const statuses = ["done", "arrived", "on_the_way", "accepted", "offered", "new"] as const;
    hold(
      statuses.map((status, at) =>
        planned(
          {
            status,
            techId: status === "new" || status === "offered" ? null : MIKE,
            start: `2026-12-22T${15 + at}:00:00Z`,
          },
          { board: { offeredTo: status === "offered" ? 1 : 0 } },
        ),
      ),
    );
    await open();
    const all = steps().map(([head]) => head);
    const meanings = words(card(JOBS));
    hold([planned({ status: "arrived", techId: MIKE, start: "2026-12-22T15:00:00Z" })]);

    await openAgain();

    expect(all).toEqual([
      "Needs a tech 1",
      "Waiting for an answer 1",
      "Accepted 1",
      "On the way 1",
      "Arrived 1",
      "Done 1",
    ]);
    expect(meanings).toContain("Nobody has it yet");
    expect(meanings).toContain("Driving to the customer");
    expect(steps().map(([head]) => head)).toEqual(["Arrived 1"]);
  });

  it("Given a late job that is on the day's calendar too, then it shows once, at its step, with one button", async () => {
    const at = { techId: MIKE, start: "2026-12-22T15:00:00Z", status: "accepted" } as const;
    const late = planned(at, { board: { customerName: "Late Person", scheduledAt: at.start } });
    const other = planned(at, { board: { customerName: "Other Person" } });
    const needsYou = [{ ...lateItem("+15551112222"), job: late.job }];
    hold([late, other]);
    world.board = () => ok(today({ openNow: [late.job, other.job], needsYou, needsYouCount: 1 }));

    await open();

    expect(steps()).toEqual([
      [
        "Accepted 2",
        expect.stringContaining("Late Person"),
        expect.stringContaining("Other Person"),
      ],
    ]);
    // The row itself opens the job; beside it there is one button.
    expect(words(row(JOBS, "Late Person"))).toContain("Call");
    expect(words(row(JOBS, "Late Person"))).not.toMatch(/Close job|Do it now|Assign/);
  });

  it("Given a tech who is at a job planned for a later day, then it is at its step, with its day", async () => {
    const start = "2026-12-24T15:00:00Z";
    const early = planned(
      { status: "arrived", techId: MIKE, start },
      { board: { customerName: "Early Person", scheduledAt: start } },
    );
    hold([]);
    world.board = () =>
      ok(today({ techs: [todayTech(MIKE, "Mike", { now: { job: early.job, start } })] }));

    await open();

    expect(steps()).toEqual([["Arrived 1", expect.stringContaining("Early Person")]]);
    expect(words(row(JOBS, "Early Person"))).toContain("Dec 24");
  });

  it("Given more than 3 done jobs, then one row counts them and a press shows them; given 3, they show", async () => {
    const done = (count: number) =>
      Array.from({ length: count }, (_, at) =>
        planned(
          { status: "done", techId: MIKE, start: `2026-12-22T1${at}:00:00Z` },
          { board: { customerName: `Person ${at}` } },
        ),
      );
    hold(done(4));
    await open();
    const folded = [steps(), rows(JOBS).length];
    await press(controls(card(JOBS) as Element).find((one) => words(one).startsWith("Done 4")));
    const unfolded = rows(JOBS).length;
    hold(done(3));

    await openAgain();

    expect(folded).toEqual([[["Done 4"]], 0]);
    expect(unfolded).toBe(4);
    expect(rows(JOBS)).toHaveLength(3);
  });

  it("Given a tech's accepted jobs of today, then their row counts the ones they are not at yet", async () => {
    const at = (hour: number, status: "accepted" | "done" = "accepted", techId = MIKE) =>
      planned({ status, techId, start: `2026-12-22T${hour}:00:00Z` });
    const now = at(19);
    hold([now, at(20), at(21), at(16, "done"), at(22, "accepted", DANI)]);
    world.board = () =>
      ok(
        today({
          techs: [
            todayTech(MIKE, "Mike", { now: { job: now.job, start: now.block.start } }),
            todayTech(CARLOS, "Carlos"),
          ],
        }),
      );

    await open();

    expect(words(row(TECHS, "Mike"))).toContain("2 more today");
    expect(words(row(TECHS, "Carlos"))).not.toContain("more today");
  });

  it("Given a done job, then its price is the paid amount; an open one, its quoted price; none set, no price", async () => {
    const at = { techId: MIKE, start: "2026-12-22T15:00:00Z" };
    hold([
      planned(
        { ...at, status: "done" },
        { board: { customerName: "Paid Person", amountCents: 24000 }, quoted: 20000 },
      ),
      planned(
        { ...at, status: "accepted" },
        { board: { customerName: "Quoted Person" }, quoted: 32000 },
      ),
      planned({ ...at, status: "accepted" }, { board: { customerName: "Open Person" } }),
    ]);

    await open();

    expect(words(row(JOBS, "Paid Person"))).toContain("$240.00");
    expect(words(row(JOBS, "Paid Person"))).not.toContain("$200.00");
    expect(words(row(JOBS, "Quoted Person"))).toContain("$320.00");
    expect(row(JOBS, "Open Person")).toBeDefined();
    expect(words(row(JOBS, "Open Person"))).not.toContain("$");
  });

  // Also keeps B283 (removed person) and the job number lines of 2026-12-15-1710-job-number-screens.
  it('Given a job with no customer name, then its job type and number show; given a removed tech, "Removed person"', async () => {
    hold([
      planned(
        { status: "on_the_way", techId: GONE, start: "2026-12-22T15:00:00Z" },
        { board: { customerName: null, techName: null, number: 1042 } },
      ),
      planned(
        { status: "new", techId: null, start: "2026-12-22T21:00:00Z" },
        { board: { customerName: null, techName: null, number: 1043 } },
      ),
    ]);

    await open();

    const [noTech = "", removed = ""] = rows(JOBS).map((one) => words(one));
    expect(removed).toContain("Lockout");
    expect(removed).toContain(jobNumber(1042));
    expect(removed).toContain("Removed person");
    expect(noTech).toContain(jobNumber(1043));
    expect(noTech).not.toContain("Removed person");
    expect(pageWords()).not.toMatch(/\bnull\b|No name/);
  });

  it('Given no jobs today, then the card says "No jobs today" over the hours of the day, and Open calendar still goes to `/calendar`', async () => {
    await open();

    expect(words(card(JOBS))).toContain("No jobs today");
    expect(words(card(JOBS))).toContain("Open the calendar and press a free time to add a job.");
    expect(words(card(JOBS)).replace(/\s/g, "")).toContain("9AM12PM3PM6PM");
    expect(hrefOf(control(card(JOBS), "Open calendar"))).toBe("/calendar");
  });

  it("Given the calendar read fails, then only this card says so, with Try again; the rest of the page stays", async () => {
    world.board = () => ok(needing([balanceItem()]));
    world.calendar = () => failed("internal");
    await open();
    const broken = words(card(JOBS));
    const rest = { title: title(), needs: words(card(NEEDS)), techs: words(card(TECHS)) };
    const retries = controls(host).filter((one) => words(one) === "Try again").length;
    world.calendar = null;

    await press(control(card(JOBS), "Try again"));

    expect(broken).toMatch(/couldn.t load/i);
    expect(broken).not.toContain("No jobs today");
    expect(rest.title).toBe("Good morning");
    expect(rest.needs).toContain("Dani owes $310.00");
    expect(rest.techs).toContain("No techs yet");
    expect(retries).toBe(1);
    expect(words(card(JOBS))).toContain("No jobs today");
  });
});

describe("today states and layout", () => {
  it("Given a business with no job at all and `job.create`, then all of Today shows, and the schedule holds the way to the first job (B559)", async () => {
    world.anyJob = false;

    await open();

    expect(title()).toBe("Good morning");
    expect(card(TECHS)).toBeDefined();
    expect(words(card(JOBS))).toContain("Your first job goes here");
    expect(control(card(JOBS), "New job")).toBeDefined();
  });

  it("Given a quiet day in a business with jobs, or a failed any-job check, then the page shows with its calm lines", async () => {
    const seen: string[] = [];
    for (const search of [null, () => failed("internal")]) {
      world.search = search;
      await openAgain();
      seen.push(pageWords());
    }

    expect(seen).toHaveLength(2);
    for (const text of seen) {
      expect(text).not.toContain("Needs you");
      expect(text).toContain("No jobs today");
      expect(text).toContain("Jobs today");
      expect(text).not.toContain("Your first job goes here");
      expect(text).not.toContain("No activity today");
    }
  });

  // From 2026-12-14-2300-web-dashboard (States), kept as before.
  it("Given the board is loading, then the loading state shows; given it failed, then Try again asks again and Today shows", async () => {
    world.board = () => new Promise<Result>(() => undefined);
    await open();
    const loading = words(host.querySelector('[role="status"]'));
    world.board = () => failed("internal");
    await openAgain();
    const error = pageWords();
    world.board = () => ok(needing([noTechItem()]));

    await press(control(host, "Try again"));

    expect(loading).toContain("Loading");
    expect(error).toMatch(/couldn.t load/i);
    expect(words(card(JOBS))).toContain("Kevin Brooks");
  });

  describe("Given a job change, a slow poll, offline, a failed reload or lost access, then the page behaves as before, the schedule too", () => {
    beforeEach(() => {
      const job = kevinWaits();
      const nina = boardJob({ customerName: "Nina Day", techId: MIKE, techName: "Mike" });
      world.days["2026-12-22"]?.push(
        calendarJob({ id: nina.id, techId: MIKE, start: "2026-12-22T22:00:00Z" }),
      );
      world.board = () =>
        ok(today({ today: [job, nina], needsYou: [noTechItem(job)], needsYouCount: 1 }));
    });
    const asks = () => ({
      board: callsOf("getBoard").length,
      schedule: callsOf("getCalendar").length,
    });

    it("a job change asks the board and the schedule again at once", async () => {
      await open();
      const before = asks();

      act(() => live.change());
      await settle();

      expect(asks()).toEqual({ board: before.board + 1, schedule: before.schedule + 1 });
    });

    it("the slow poll asks both once a minute while live", async () => {
      await open();
      const before = asks();
      await wait(30_000);
      const early = asks();

      await wait(31_000);

      expect(early).toEqual(before);
      expect(asks()).toEqual({ board: before.board + 1, schedule: before.schedule + 1 });
    });

    it("offline keeps the held page and schedule under the banner", async () => {
      await open();

      online = false;
      onlineManager.setOnline(false);
      act(() => {
        window.dispatchEvent(new Event("offline"));
      });
      await settle();

      expect(pageWords()).toContain("You're offline");
      expect(words(row(JOBS, "Kevin Brooks"))).toContain("3:00 PM");
      expect(words(row(JOBS, "Nina Day"))).toContain("4:00 PM");
    });

    it("a failed reload keeps the held page and schedule under the stale banner", async () => {
      await open();
      world.board = () => failed("internal");
      world.calendar = () => failed("internal");

      act(() => live.change());
      await settle();

      expect(pageWords()).toContain("Couldn't refresh");
      expect(words(row(JOBS, "Kevin Brooks"))).toContain("3:00 PM");
      expect(words(row(JOBS, "Nina Day"))).toContain("4:00 PM");

      world.board = () => ok(today());
      world.calendar = null;
      await press(control(host, "Try again"));

      expect(pageWords()).not.toContain("Couldn't refresh");
      expect(words(card(JOBS))).toContain("4:00 PM");
    });

    it("a failed reload of the schedule alone keeps the page and the held day under the stale banner", async () => {
      await open();
      world.calendar = () => failed("internal");

      act(() => live.change());
      await settle();

      expect(pageWords()).toContain("Couldn't refresh");
      expect(words(row(JOBS, "Kevin Brooks"))).toContain("3:00 PM");
      expect(words(row(JOBS, "Nina Day"))).toContain("4:00 PM");

      world.calendar = null;
      await press(control(host, "Try again"));

      expect(pageWords()).not.toContain("Couldn't refresh");
      expect(words(row(JOBS, "Nina Day"))).toContain("4:00 PM");
    });

    it.each(["permission_denied", "no_business", "not_found"])(
      "lost access (%s) takes the held page and schedule away",
      async (code) => {
        await open();
        const held = row(JOBS, "Nina Day") !== undefined;
        world.board = () => failed(code, code === "not_found" ? 404 : 403);
        world.calendar = world.board;

        act(() => live.change());
        await settle();

        expect(held).toBe(true);
        expect(pageWords()).toMatch(/couldn.t load/i);
        expect(pageWords()).not.toContain("Kevin Brooks");
        expect(pageWords()).not.toContain("Nina Day");
        expect(card(JOBS)).toBeUndefined();
      },
    );
  });

  // happy-dom has no layout: this holds the rule that makes it wrap. Look at 390 px in a browser too.
  it("Given a wide window, then Today's jobs and Your techs are side by side; given 390 px, then one under the other with nothing cut off", async () => {
    world.board = () => ok(needing([balanceItem()]));

    await open();

    const jobs = card(JOBS);
    const techs = card(TECHS);
    let box = jobs?.parentElement ?? null;
    while (box && !box.contains(techs ?? null)) box = box.parentElement;
    const look = `${box?.getAttribute("style") ?? ""} ${box?.className ?? ""}`;
    expect(jobs).toBeDefined();
    expect(techs).toBeDefined();
    expect(techs?.parentElement?.contains(card(NEEDS) ?? null)).toBe(true);
    expect(techs?.parentElement?.contains(card(JOBS) ?? null)).toBe(false);
    expect(look).toMatch(/flex-wrap: ?wrap|\bflex-wrap\b|auto-fit|auto-fill|\b(sm|md|lg|xl):/);
    // A column's least width must fit 390 px less the page's sides, or be capped by min(100%, ...).
    const capped = look.replace(/min\([^)]*100%[^)]*\)/g, "");
    const widths = [...capped.matchAll(/(\d+)px/g)].map((match) => Number(match[1]));
    expect(widths.filter((width) => width > 326)).toEqual([]);
  });
});

describe("today permissions", () => {
  const without = (action: string) => ({ [A]: OWNER.filter((one) => one !== action) });

  it("Given no `job.assign`, then no Assign button; no `settlement.manage`, then no Settle up button", async () => {
    world.board = () => ok(needing([noTechItem(), balanceItem()]));
    await open(without("job.assign"));
    const buttons = () =>
      [...rows(JOBS), ...rows(NEEDS)].map((one) => controls(one).map((each) => words(each)));
    const noAssign = buttons();

    await openAgain(without("settlement.manage"));

    expect(noAssign).toEqual([[], ["Settle up"]]);
    expect(buttons()).toEqual([["Assign"], []]);
  });

  it("Given Money's business is not the one Today shows, then question and balance rows have no button", async () => {
    world.board = () => ok(needing([notClosedItem(), questionItem(), balanceItem()]));

    await open({ [EARLIER]: ["balance.view_own", "balance.view_all"], [A]: OWNER });

    expect(callsOf("getBoard")[0]?.query?.businessId).toBe(A);
    expect(rows(NEEDS).map((one) => controls(one).map((each) => words(each)))).toEqual([
      ["See all"],
      [],
      [],
    ]);
  });

  it("Given the business changes while a drawer is open, then it closes and nothing of the first business shows", async () => {
    kevinWaits();
    const ofA = world.board;
    const ofB = ok(needing([noTechItem(kevin({ customerName: "Other Person" }))]));
    world.board = (businessId) => (businessId === B ? ofB : ofA(businessId));
    await open({ [A]: OWNER });
    await pressAssign();
    const wasOpen = drawer() !== null;
    world.days = {};

    act(() => session.set({ [B]: OWNER }));
    await settle();

    expect(wasOpen).toBe(true);
    expect(drawer()).toBeNull();
    expect(pageWords()).toContain("Other Person");
    expect(words(document.body)).not.toContain("Kevin Brooks");
  });

  it("Given no business with `job.view_all`, then the no access state shows, as before", async () => {
    await open({ [A]: ["job.accept"] });

    expect(title()).toBe("Today");
    expect(pageWords()).toMatch(/No access/);
    expect(pageWords()).not.toContain("Try again");
    expect(callsOf("getBoard")).toEqual([]);
    expect(callsOf("getCalendar")).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-23-0042-login-person-name (Web Today)
describe("today greets the person by name (B483)", () => {
  const login = (parts: { name?: string | null | undefined } = {}) =>
    ok({ email: "boss@keys.test", username: "locksmith_1", ...parts });

  it('Given the name "Avi Cohen", when Today shows at 9:00 AM business time, then the title is "Good morning, Avi"', async () => {
    vi.setSystemTime(new Date("2026-12-22T15:00:00Z"));
    world.login = () => login({ name: "Avi Cohen" });

    await open();

    expect(title()).toBe("Good morning, Avi");
  });

  it("Given a name with spaces around it, then the title has its first word only", async () => {
    world.login = () => login({ name: "  Avi   Cohen " });

    await open();

    expect(title()).toBe("Good morning, Avi");
  });

  it.each([
    ["null", { name: null }],
    ["missing", {}],
    ["blank", { name: "   " }],
  ])(
    'Given no name (%s), then the title is "Good morning", never the username or email',
    async (_, parts) => {
      world.login = () => login(parts);

      await open();

      // The login was read, so the missing name is what is left out.
      expect(callsOf("getMyLogin")).toHaveLength(1);
      expect(title()).toBe("Good morning");
      expect(pageWords()).not.toMatch(/locksmith_1|boss@keys/);
    },
  );

  it('Given the login read is loading, then Today shows at once with "Good morning"; when the name arrives, the title gets it', async () => {
    let arrive: (answer: Result) => void = () => undefined;
    world.login = () =>
      new Promise<Result>((resolve) => {
        arrive = resolve;
      });
    await open();
    const loading = { title: title(), needs: card(JOBS), schedule: card(JOBS) };

    arrive(login({ name: "Avi Cohen" }));
    await settle();

    expect(loading.title).toBe("Good morning");
    expect(loading.needs).toBeDefined();
    expect(loading.schedule).toBeDefined();
    expect(title()).toBe("Good morning, Avi");
  });

  it('Given the login read failed, then Today shows at once with "Good morning"', async () => {
    world.login = () => failed("internal");

    await open();

    expect(callsOf("getMyLogin").length).toBeGreaterThan(0);
    expect(title()).toBe("Good morning");
    expect(card(JOBS)).toBeDefined();
    expect(card(JOBS)).toBeDefined();
    expect(pageWords()).not.toContain("Try again");
  });

  // Tokyo is UTC+9: its part of the day differs from Chicago's and from UTC's at each time.
  it.each([
    ["America/Chicago", "11:59 AM", "2026-12-22T17:59:00Z", "Good morning, Avi"],
    ["America/Chicago", "12:00 PM", "2026-12-22T18:00:00Z", "Good afternoon, Avi"],
    ["America/Chicago", "4:59 PM", "2026-12-22T22:59:00Z", "Good afternoon, Avi"],
    ["America/Chicago", "5:00 PM", "2026-12-22T23:00:00Z", "Good evening, Avi"],
    ["Asia/Tokyo", "12:30 PM", "2026-12-22T03:30:00Z", "Good afternoon, Avi"],
    ["Asia/Tokyo", "8:00 PM", "2026-12-22T11:00:00Z", "Good evening, Avi"],
  ])(
    'Given a name and a business in %s at %s, then the title is "Good morning, Avi" before 12:00, "Good afternoon, Avi" before 17:00 and "Good evening, Avi" after, by the business time zone, and the line under it still has the board\'s own day',
    async (timeZone, _clock, at, greeting) => {
      vi.setSystemTime(new Date(at));
      world.board = () => ok(today({ timeZone }));
      world.login = () => login({ name: "Avi Cohen" });

      await open();

      expect(title()).toBe(greeting);
      expect(texts(host)).toContain("Tuesday, December 22. Here is your day.");
    },
  );

  it('Given no board yet, or a failed first read, then the title is "Today", with no name', async () => {
    world.login = () => login({ name: "Avi Cohen" });
    world.board = () => new Promise<Result>(() => undefined);
    await open();
    const loading = title();
    world.board = () => failed("internal");

    await openAgain();

    expect(loading).toBe("Today");
    expect(title()).toBe("Today");
  });
});

// B738: agent-os/specs/2026-12-26-0900-tax-on-top/b738.md
describe("today's schedule with tax", () => {
  /** A done $100 job and an open one quoted $320; what each row says in money. */
  async function prices(tax: { taxCents?: number | null }) {
    const done = calendarJob({ status: "done", techId: MIKE, start: "2026-12-22T15:00:00Z" });
    const open = calendarJob({ quotedPriceCents: 32_000, start: "2026-12-22T21:00:00Z" });
    world.days = { "2026-12-22": [done, open] };
    world.board = () =>
      ok(
        today({
          closed: [
            boardJob({
              id: done.id,
              status: "done",
              customerName: "Paid Person",
              amountCents: 10_000,
              ...tax,
            }),
          ],
          today: [boardJob({ id: open.id, customerName: "Quoted Person", taxCents: null })],
        }),
      );
    await openAgain();
    return ["Paid Person", "Quoted Person"].map(
      (name) => /\$[\d,.]+/.exec(words(row(JOBS, name)))?.[0],
    );
  }

  it("W14. Given a taxed job done today, then Today's schedule row shows $108.00; an open one its quote", async () => {
    const seen = await prices({ taxCents: 800 });

    expect(seen).toEqual(["$108.00", "$320.00"]);
  });

  it("W15. Given `taxCents` 0, null or left out, then Today's schedule row reads exactly as today", async () => {
    const seen = [];
    for (const tax of [{ taxCents: 0 }, { taxCents: null }, {}]) seen.push(await prices(tax));

    expect(seen).toEqual(Array(3).fill(["$100.00", "$320.00"]));
  });
});
