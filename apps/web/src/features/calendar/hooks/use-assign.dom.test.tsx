// Spec: agent-os/specs/2026-12-15-2050-web-calendar-assign (every line). Design:
// B228 header and Customer row: agent-os/specs/2026-12-18-1930-calendar-assign-header. Assumed: the
// line above the title is the `h2`'s previous sibling in the drawer's header; the Customer row is
// a `dt` "Customer" whose `dd` holds the line, after Where.
// design/web/calendar-week-and-assign (Assign tech / Drawer, Tech busy, Move to another tech /
// Drawer, Assign tech / Error). The whole page with its hooks in happy-dom: what it asks the API
// as the owner clicks blocks, picks techs and presses buttons. No network: getApi is a fake that
// answers by route id; the signed in person is a fake. Examples use the design's frames: Thursday
// 2025-12-11, America/New_York, now 2:40 PM there.
// Since B504 (agent-os/specs/2026-12-23-1500-web-calendar-v4) a block's Assign tech or Move button opens it.
// Assumed markup: blocks carry `data-job` (id); a week card has only Move; the drawer is the
// shared Drawer (`role="dialog"`, its title in the `h2`); each tech row is a `<button data-tech="<id>"
// aria-pressed>` (the current tech's row is `disabled`); the list's loading line is `role="status"`;
// the Day grid's preview block carries `data-preview` (never `data-job`) inside the tech's
// `data-column`; the Tech busy check is `role="alertdialog"` with a button per free tech's name.
import type { Calendar, CalendarJob, FreeTech, FreeTechs, FreeTechsJob } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a1";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a3";
const SARA = "0193b6a0-7c00-7000-8000-0000000000a4";

const DRAIN = "0193b6a0-7c00-7000-8000-0000000000c1";
const FRESH = "0193b6a0-7c00-7000-8000-0000000000c2";
const OUTLET = "0193b6a0-7c00-7000-8000-0000000000c3";
const LOCK = "0193b6a0-7c00-7000-8000-0000000000c4";
const ROAD = "0193b6a0-7c00-7000-8000-0000000000c5";
const ARRIVED = "0193b6a0-7c00-7000-8000-0000000000c6";
const DONE = "0193b6a0-7c00-7000-8000-0000000000c7";

const NEW_YORK = "America/New_York";

const job = (parts: Partial<CalendarJob> & { id: string }): CalendarJob => ({
  status: "accepted",
  urgent: false,
  techId: DANI,
  jobType: { name: "Car lockout", icon: "car" },
  address: "1 Main St",
  start: "2025-12-11T16:00:00.000Z",
  minutes: 60,
  quotedPriceCents: null,
  offeredTo: 0,
  customerName: null,
  lateSince: null,
  techPhone: null,
  ...parts,
});

/** The design's Thursday: Drain cleaning offered at 5:00 PM, Mike's Outlet repair at 4:30 PM. */
const thursday = (): CalendarJob[] => [
  job({
    id: DONE,
    status: "done",
    jobType: { name: "Safe opening", icon: "lock" },
    start: "2025-12-11T13:00:00.000Z",
  }),
  job({
    id: FRESH,
    status: "new",
    techId: null,
    jobType: { name: "Car lockout", icon: "car" },
    start: "2025-12-11T14:00:00.000Z",
  }),
  job({
    id: LOCK,
    status: "accepted",
    techId: DANI,
    jobType: { name: "Lock change", icon: "lock" },
    address: "Park Slope · 7th Ave",
    start: "2025-12-11T16:30:00.000Z",
  }),
  job({
    id: ROAD,
    status: "on_the_way",
    techId: DANI,
    jobType: { name: "Rekey", icon: "key" },
    start: "2025-12-11T18:30:00.000Z",
  }),
  job({
    id: ARRIVED,
    status: "arrived",
    techId: MIKE,
    jobType: { name: "AC service call", icon: "fan" },
    start: "2025-12-11T19:00:00.000Z",
  }),
  job({
    id: OUTLET,
    status: "accepted",
    techId: MIKE,
    jobType: { name: "Outlet repair", icon: "bolt" },
    address: "Windsor Terrace",
    start: "2025-12-11T21:30:00.000Z",
  }),
  job({
    id: DRAIN,
    status: "offered",
    techId: null,
    jobType: { name: "Drain cleaning", icon: "drain" },
    address: "Bay Ridge · 82nd St",
    start: "2025-12-11T22:00:00.000Z",
  }),
];

const tech = (parts: Partial<FreeTech> & { id: string; name: string }): FreeTech => ({
  current: false,
  overlapMinutes: 0,
  freeFrom: null,
  freeUntil: null,
  jobsThatDay: 0,
  clashes: [],
  ...parts,
});

const mikeBusy = tech({
  id: MIKE,
  name: "Mike",
  overlapMinutes: 30,
  clashes: [{ jobId: OUTLET, start: "2025-12-11T21:30:00.000Z", minutes: 60 }],
});

/** Free techs of the Drain cleaning job (design Assign tech / Drawer), free first. */
const drainTechs = (): FreeTech[] => [
  tech({ id: DANI, name: "Dani", freeFrom: "2025-12-11T20:10:00.000Z" }),
  tech({ id: CARLOS, name: "Carlos" }),
  tech({ id: SARA, name: "Sara" }),
  mikeBusy,
];

/** Free techs of Dani's Lock change at 11:30 AM (design Move to another tech / Drawer). */
const lockTechs = (): FreeTech[] => [
  tech({ id: DANI, name: "Dani", current: true }),
  tech({ id: MIKE, name: "Mike", freeFrom: "2025-12-11T16:00:00.000Z" }),
  tech({ id: CARLOS, name: "Carlos", freeUntil: "2025-12-11T17:15:00.000Z" }),
  tech({
    id: SARA,
    name: "Sara",
    freeFrom: "2025-12-11T15:30:00.000Z",
    freeUntil: "2025-12-11T18:00:00.000Z",
  }),
];

type Input = {
  params?: { jobId: string };
  query?: { businessId: string; from?: string; days?: number };
  body?: { businessId: string; techId?: string; allowOverlap?: boolean };
};
type Result =
  | { ok: true; value: unknown }
  | { ok: false; status?: number; error: { code: string; message: string; details?: unknown } };

const api = vi.hoisted(() => ({
  calls: [] as { route: string; input: unknown }[],
  answer: (_route: string, _input: unknown): unknown => undefined,
}));
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id: string }, input: unknown) => {
      api.calls.push({ route: route.id, input });
      return api.answer(route.id, input);
    },
  }),
}));
const auth = vi.hoisted(() => ({ businesses: {} as Record<string, string[]> }));
vi.mock("../../auth", () => ({ useBusinesses: () => auth.businesses, useUserId: () => null }));

/** What the fake API holds and answers. Tests change these before or between presses. */
const world = {
  jobs: thursday(),
  free: (jobId: string): Result | Promise<Result> => ({
    ok: true,
    value: freeAnswer(jobId, jobId === LOCK ? lockTechs() : drainTechs()),
  }),
  assign: (_input: Input): Result | Promise<Result> => ({ ok: true, value: { job: {} } }),
  move: (_input: Input): Result | Promise<Result> => ({
    ok: true,
    value: { job: {}, techNotified: true },
  }),
};

/** The header of each job (B228): the design's #11852 Jordan Patel $95 offered to 2, #11838 Ana Ruiz $300. */
const headers: Record<string, FreeTechsJob> = {
  [DRAIN]: { number: 11852, customerName: "Jordan Patel", quotedPriceCents: 9500, offeredTo: 2 },
  [FRESH]: { number: 11853, customerName: null, quotedPriceCents: null, offeredTo: 0 },
  [LOCK]: { number: 11838, customerName: "Ana Ruiz", quotedPriceCents: 30000, offeredTo: 0 },
};

function freeAnswer(jobId: string, techs: FreeTech[], header?: FreeTechsJob): FreeTechs {
  const held = world.jobs.find((one) => one.id === jobId);
  return {
    jobId,
    timeZone: NEW_YORK,
    start: held?.start ?? "2025-12-11T22:00:00.000Z",
    minutes: 60,
    techs,
    job: header ??
      headers[jobId] ?? { number: 1900, customerName: null, quotedPriceCents: null, offeredTo: 0 },
  };
}

const failed = (code: string, status?: number, details?: unknown): Result => ({
  ok: false,
  ...(status === undefined ? {} : { status }),
  error: { code, message: code, ...(details === undefined ? {} : { details }) },
});
const busyAnswer = () => failed("tech_busy", 409, [{ path: "busyJobIds", message: OUTLET }]);

function answer(route: string, input: unknown): Result | Promise<Result> {
  const asked = input as Input;
  if (route === "getCalendar") {
    const value: Calendar = {
      timeZone: NEW_YORK,
      from: asked.query?.from ?? "2025-12-11",
      days: asked.query?.days ?? 1,
      techs: [
        { id: DANI, name: "Dani" },
        { id: MIKE, name: "Mike" },
        { id: CARLOS, name: "Carlos" },
        { id: SARA, name: "Sara" },
      ],
      jobs: world.jobs,
    };
    return { ok: true, value };
  }
  if (route === "getFreeTechs") return world.free(asked.params?.jobId ?? "");
  if (route === "assignJob") return world.assign(asked);
  if (route === "takeBackJob") return world.move(asked);
  return failed("not_found", 404);
}

/** A promise the test settles by hand: the answer "has not come" until then. */
function later() {
  let settleWith: (result: Result) => void = () => undefined;
  const promise = new Promise<Result>((resolve) => {
    settleWith = resolve;
  });
  return { promise, settleWith };
}

let host: HTMLElement;
let root: Root;

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

// 2:40 PM in New York on Thursday 2025-12-11 (the design's now line).
const NOW = "2025-12-11T19:40:00Z";

async function open() {
  vi.setSystemTime(new Date(NOW));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <CalendarPage />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const clean = (node: Element | null | undefined) =>
  node?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const drawer = () => document.querySelector<HTMLElement>('[role="dialog"]');
const busy = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
const buttonIn = (scope: Element | null, name: string) =>
  [...(scope?.querySelectorAll("button") ?? [])].find(
    (one) => clean(one) === name || one.getAttribute("aria-label") === name,
  );
/** The Day / Week switch is radios (`Segmented`). */
const showWeek = () =>
  press(
    [...host.querySelectorAll<HTMLElement>('[role="radio"]')].find((one) => clean(one) === "Week"),
  );
const rows = () => [...(drawer()?.querySelectorAll<HTMLElement>("[data-tech]") ?? [])];
const row = (techId: string) =>
  drawer()?.querySelector<HTMLElement>(`[data-tech="${techId}"]`) ?? undefined;
const block = (jobId: string) =>
  host.querySelector<HTMLElement>(`[data-job="${jobId}"]:not([data-preview])`) ?? undefined;
const preview = () => host.querySelector<HTMLElement>("[data-preview]");
const callsOf = (route: string) =>
  api.calls.filter((call) => call.route === route).map((call) => call.input as Input);
const changes = () => [...callsOf("assignJob"), ...callsOf("takeBackJob")];

async function press(target: HTMLElement | undefined) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}
async function pressEscape(target: HTMLElement | null) {
  if (!target) throw new Error("no drawer");
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  await settle();
}
/** The block's own button for the drawer: "Assign tech", or "Move … to another tech" (B504). */
const starter = (jobId: string) =>
  [...(block(jobId)?.querySelectorAll<HTMLElement>("button") ?? [])].find((one) =>
    /^(Assign tech|Move .+ to another tech)/.test(one.getAttribute("aria-label") ?? clean(one)),
  );
/** Opens the drawer of a block. */
const openJob = (jobId: string) => press(starter(jobId));
/** The drawer's main button: "Pick a tech", "Assign to …" or "Move to …". */
const mainButton = () =>
  [...(drawer()?.querySelectorAll("button") ?? [])].find((one) =>
    /^(Pick a tech|Assign to .+|Move to .+|Sending)$/.test(clean(one)),
  );

beforeEach(() => {
  vi.useFakeTimers();
  api.calls.length = 0;
  api.answer = answer;
  world.jobs = thursday();
  world.free = (jobId) => ({
    ok: true,
    value: freeAnswer(jobId, jobId === LOCK ? lockTechs() : drainTechs()),
  });
  world.assign = () => ({ ok: true, value: { job: {} } });
  world.move = () => ({ ok: true, value: { job: {}, techNotified: true } });
  // Two businesses giving `job.view_all` and `job.assign`; the page shows the first by id (A).
  auth.businesses = {
    [B]: ["job.view_all", "job.assign"],
    [A]: ["job.view_all", "job.assign"],
  };
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("calendar assign open the drawer", () => {
  it('Given an owner with `job.assign` and a `new` or `offered` job block, when they press its Assign tech, then the Assign tech drawer opens with the job type as title, the status above it, When ("Today, 5:00–6:00 PM · about 1 hour") and Where (the address), and the free techs of that job are asked once', async () => {
    await open();

    await openJob(DRAIN);

    const panel = drawer();
    const words = clean(panel);
    expect(panel?.querySelector("h2")?.textContent).toBe("Drain cleaning");
    expect(words.indexOf("Needs a tech")).toBeGreaterThan(-1);
    expect(words.indexOf("Needs a tech")).toBeLessThan(words.indexOf("Drain cleaning"));
    expect(words).toContain("Today, 5:00–6:00 PM · about 1 hour");
    expect(words).toContain("Bay Ridge · 82nd St");
    expect(callsOf("getFreeTechs")).toEqual([
      { params: { jobId: DRAIN }, query: { businessId: A } },
    ]);

    await press(buttonIn(drawer(), "Cancel"));
    await openJob(FRESH);

    expect(drawer()?.querySelector("h2")?.textContent).toBe("Car lockout");
    expect(clean(drawer())).toContain("Needs a tech");
    expect(callsOf("getFreeTechs").at(-1)?.params).toEqual({ jobId: FRESH });
  });

  it('Given an `accepted` or `on_the_way` job block, when the owner presses its Move, then the drawer opens titled "Move to another tech" and its tech list is asked the same way', async () => {
    await open();

    await openJob(LOCK);
    const accepted = clean(drawer());
    const lockAsks = callsOf("getFreeTechs");
    await press(buttonIn(drawer(), "Cancel"));
    await openJob(ROAD);

    expect(accepted).toContain("Move to another tech");
    expect(lockAsks).toEqual([{ params: { jobId: LOCK }, query: { businessId: A } }]);
    expect(clean(drawer())).toContain("Move to another tech");
    expect(callsOf("getFreeTechs").at(-1)).toEqual({
      params: { jobId: ROAD },
      query: { businessId: A },
    });
  });

  it("Given an `offered` or `accepted` job block, when the drawer opens, then the status above the title takes the status pill's colour (warning, accent)", async () => {
    await open();

    await openJob(DRAIN);
    const offered = drawer()?.querySelector<HTMLElement>("[data-status]")?.style.color;
    await press(buttonIn(drawer(), "Cancel"));
    await openJob(LOCK);

    expect(offered).toBe("var(--color-warning)");
    expect(drawer()?.querySelector<HTMLElement>("[data-status]")?.style.color).toBe(
      "var(--color-accent)",
    );
  });

  it("Given a `done` job block, when it shows, then it has no Assign and no Move", async () => {
    await open();

    expect(starter(LOCK)).toBeDefined();
    expect(starter(DONE)).toBeUndefined();
  });

  // Spec: agent-os/specs/2026-12-18-1800-take-back-any-status (B234, Edan on issue 333)
  it("Given an `arrived` job block, when the owner with `job.assign` presses its Move, then the Move drawer opens", async () => {
    await open();

    await openJob(ARRIVED);

    expect(clean(drawer())).toContain("Move to another tech");
    expect(callsOf("getFreeTechs")).toEqual([
      { params: { jobId: ARRIVED }, query: { businessId: A } },
    ]);
  });

  it("Given a job card in the Week view, when the owner presses its Move, then the same drawer opens for that job", async () => {
    await open();
    await showWeek();

    await openJob(LOCK);

    expect(drawer()?.querySelector("h2")?.textContent).toBe("Lock change");
    expect(callsOf("getFreeTechs")).toEqual([
      { params: { jobId: LOCK }, query: { businessId: A } },
    ]);
  });

  it("Given the drawer is open, when the owner presses Cancel, the close button or Escape, then it closes, the preview goes and nothing is sent", async () => {
    await open();

    await openJob(DRAIN);
    await press(row(DANI));
    const previewBefore = preview();
    await press(buttonIn(drawer(), "Cancel"));
    const afterCancel = drawer();
    await openJob(DRAIN);
    await press(row(DANI));
    await press(buttonIn(drawer(), "Close"));
    const afterClose = drawer();
    await openJob(DRAIN);
    await press(row(DANI));
    await pressEscape(drawer());

    expect(previewBefore).not.toBeNull();
    expect(afterCancel).toBeNull();
    expect(afterClose).toBeNull();
    expect(drawer()).toBeNull();
    expect(preview()).toBeNull();
    expect(changes()).toEqual([]);
  });
});

describe("calendar assign tech list", () => {
  it("Given the free techs answer, when the list shows, then the rows keep the API order (free first, then fewer overlap minutes)", async () => {
    world.free = (jobId) => ({
      ok: true,
      value: freeAnswer(jobId, [
        tech({ id: SARA, name: "Sara" }),
        tech({ id: DANI, name: "Dani" }),
        tech({
          id: CARLOS,
          name: "Carlos",
          overlapMinutes: 15,
          clashes: [{ jobId: OUTLET, start: "2025-12-11T21:45:00.000Z", minutes: 60 }],
        }),
        mikeBusy,
      ]),
    });
    await open();

    await openJob(DRAIN);

    expect(rows().map((one) => one.getAttribute("data-tech"))).toEqual([SARA, DANI, CARLOS, MIKE]);
  });

  it('Given a free tech with only `freeFrom` 3:10 PM, when the row shows, then it reads the name, "Free from 3:10 PM" and a Free pill; with `freeFrom` and `freeUntil` both null, then "Free all day"', async () => {
    await open();

    await openJob(DRAIN);

    expect(clean(row(DANI))).toContain("Dani");
    expect(clean(row(DANI))).toContain("Free from 3:10 PM");
    expect(clean(row(DANI))).toMatch(/\bFree$/);
    expect(clean(row(CARLOS))).toContain("Free all day");
  });

  it('Given a free tech with only `freeUntil` 12:15 PM, when the row shows, then it reads "Free until 12:15 PM"; with both 10:30 AM and 1:00 PM, then "Free 10:30 AM–1:00 PM"', async () => {
    await open();

    await openJob(LOCK);

    expect(clean(row(CARLOS))).toContain("Free until 12:15 PM");
    expect(clean(row(SARA))).toContain("Free 10:30 AM–1:00 PM");
  });

  it('Given a tech with `overlapMinutes` 30 and a clash 4:30–5:30 PM that is a calendar block, when the row shows, then it reads that block\'s job type and "4:30–5:30 PM" with an "Overlaps 30 min" pill; a clash not on the calendar reads the time only', async () => {
    await open();
    await openJob(DRAIN);
    const named = clean(row(MIKE));
    await press(buttonIn(drawer(), "Cancel"));
    world.jobs = thursday().filter((one) => one.id !== OUTLET);
    await press(buttonIn(host, "Next day"));
    await press(buttonIn(host, "Previous day"));

    await openJob(DRAIN);

    expect(named).toContain("Outlet repair 4:30–5:30 PM");
    expect(named).toContain("Overlaps 30 min");
    expect(clean(row(MIKE))).toContain("4:30–5:30 PM");
    expect(clean(row(MIKE))).not.toContain("Outlet repair");
    expect(clean(row(MIKE))).toContain("Overlaps 30 min");
  });

  it('Given the move drawer, when the list shows, then the tech who holds the job (`current`) reads "Has this job now" with a Now pill and cannot be picked', async () => {
    await open();
    await openJob(LOCK);

    await press(row(DANI));

    expect(clean(row(DANI))).toContain("Has this job now");
    expect(clean(row(DANI))).toMatch(/\bNow$/);
    expect(row(DANI)?.hasAttribute("disabled")).toBe(true);
    expect(row(DANI)?.getAttribute("aria-pressed")).not.toBe("true");
    expect(clean(mainButton())).toBe("Pick a tech");
  });

  it("Given the list is loading or fails, when the drawer shows, then the rows show a loading state, or a short reason with Try again that asks the list again", async () => {
    const pending = later();
    world.free = () => pending.promise;
    await open();

    await openJob(DRAIN);
    const loading = drawer()?.querySelector('[role="status"]');
    const rowsWhileLoading = rows().length;
    pending.settleWith(failed("internal", 500));
    await settle();
    const failedWords = clean(drawer());
    world.free = (jobId) => ({ ok: true, value: freeAnswer(jobId, drainTechs()) });
    await press(buttonIn(drawer(), "Try again"));

    expect(loading).not.toBeNull();
    expect(rowsWhileLoading).toBe(0);
    expect(failedWords).toContain("Try again");
    expect(callsOf("getFreeTechs")).toHaveLength(2);
    expect(rows()).toHaveLength(4);
  });

  it('Given the assign drawer of an `offered` job, when it shows, then the note under the list reads "Assigning ends the open offer."', async () => {
    await open();

    await openJob(DRAIN);

    expect(clean(drawer())).toContain("Assigning ends the open offer.");
  });

  it('Given the move drawer of a job held by Dani, when it shows, then the note reads "Dani gets a push. The customer is not messaged."', async () => {
    await open();

    await openJob(LOCK);

    expect(clean(drawer())).toContain("Dani gets a push. The customer is not messaged.");
  });
});

describe("calendar assign pick and preview", () => {
  it('Given no tech is picked, when the drawer shows, then the main button reads "Pick a tech" and is off', async () => {
    await open();

    await openJob(DRAIN);

    expect(clean(mainButton())).toBe("Pick a tech");
    expect(mainButton()?.hasAttribute("disabled")).toBe(true);
  });

  it('Given the owner picks Dani, when the row is picked, then it is marked, the button reads "Assign to Dani" (move drawer: "Move to Dani")', async () => {
    await open();
    await openJob(DRAIN);

    await press(row(DANI));
    const assignLabel = clean(mainButton());
    const marked = row(DANI)?.getAttribute("aria-pressed");
    await press(buttonIn(drawer(), "Cancel"));
    await openJob(OUTLET);
    const moveOff = mainButton()?.hasAttribute("disabled");
    await press(row(DANI));

    expect(marked).toBe("true");
    expect(assignLabel).toBe("Assign to Dani");
    expect(moveOff).toBe(true);
    expect(clean(mainButton())).toBe("Move to Dani");
    expect(mainButton()?.hasAttribute("disabled")).toBe(false);
  });

  it("Given the Day view and Dani picked for a 5:00–6:00 PM job, when the grid shows, then a dashed preview block reads the job type and \"Dani · 5:00 PM · preview\" in Dani's column at 5:00–6:00 PM, and the job's own block stays where it is", async () => {
    await open();
    await openJob(DRAIN);

    await press(row(DANI));

    const shown = host.querySelector<HTMLElement>('[data-column="Dani"] [data-preview]');
    expect(shown).not.toBeNull();
    expect(clean(shown)).toContain("Drain cleaning");
    expect(clean(shown)).toContain("Dani · 5:00 PM · preview");
    expect(shown?.getAttribute("data-start-minute")).toBe(String(17 * 60));
    expect(shown?.getAttribute("data-minutes")).toBe("60");
    expect(shown?.className).toContain("border-dashed");
    expect(
      host.querySelector(`[data-column="Needs a tech"] [data-job="${DRAIN}"]:not([data-preview])`),
    ).not.toBeNull();
  });

  it('Given a picked tech who overlaps, when the preview shows, then it reads "overlaps" instead of "preview"', async () => {
    await open();
    await openJob(DRAIN);

    await press(row(MIKE));

    const shown = host.querySelector('[data-column="Mike"] [data-preview]');
    expect(clean(shown)).toContain("Mike · 5:00 PM · overlaps");
    expect(clean(shown)).not.toContain("preview");
  });

  it("Given the Week view, when a tech is picked, then no preview shows (the Week has no tech columns)", async () => {
    await open();
    await showWeek();
    await openJob(LOCK);

    await press(row(MIKE));

    expect(row(MIKE)?.getAttribute("aria-pressed")).toBe("true");
    expect(preview()).toBeNull();
  });
});

describe("calendar assign assign and move", () => {
  it("Given Dani picked on a `new` or `offered` job, when the owner presses Assign to Dani, then `POST /v1/jobs/{jobId}/assign` is sent once with the business id, Dani's id and `allowOverlap` false", async () => {
    await open();
    await openJob(DRAIN);
    await press(row(DANI));

    await press(mainButton());

    expect(callsOf("assignJob")).toEqual([
      { params: { jobId: DRAIN }, body: { businessId: A, techId: DANI, allowOverlap: false } },
    ]);
    expect(callsOf("takeBackJob")).toEqual([]);
  });

  it("Given Mike picked on an `accepted` job held by Dani, when the owner presses Move to Mike, then `POST /v1/jobs/{jobId}/take-back` is sent once with the business id, Mike's id and `allowOverlap` false", async () => {
    await open();
    await openJob(LOCK);
    await press(row(MIKE));

    await press(mainButton());

    expect(callsOf("takeBackJob")).toEqual([
      { params: { jobId: LOCK }, body: { businessId: A, techId: MIKE, allowOverlap: false } },
    ]);
    expect(callsOf("assignJob")).toEqual([]);
  });

  it("Given the assign or move answers 200, when it lands, then the drawer closes and the calendar is asked again, so the block shows in the new tech's column", async () => {
    world.assign = () => {
      world.jobs = world.jobs.map((one) =>
        one.id === DRAIN ? { ...one, status: "accepted", techId: DANI } : one,
      );
      return { ok: true, value: { job: {} } };
    };
    await open();
    await openJob(DRAIN);
    await press(row(DANI));
    const calendarAsks = callsOf("getCalendar").length;

    await press(mainButton());

    expect(drawer()).toBeNull();
    expect(callsOf("getCalendar").length).toBeGreaterThan(calendarAsks);
    expect(host.querySelector(`[data-column="Dani"] [data-job="${DRAIN}"]`)).not.toBeNull();
    expect(host.querySelector(`[data-column="Needs a tech"] [data-job="${DRAIN}"]`)).toBeNull();
  });

  it("Given the button was pressed, when the answer has not come, then the button is off and a second press sends nothing", async () => {
    const pending = later();
    world.assign = () => pending.promise;
    await open();
    await openJob(DRAIN);
    await press(row(DANI));

    await press(mainButton());
    const off = mainButton()?.getAttribute("aria-disabled") === "true";
    act(() => mainButton()?.click());
    await settle();

    expect(off).toBe(true);
    expect(callsOf("assignJob")).toHaveLength(1);
    pending.settleWith({ ok: true, value: { job: {} } });
    await settle();
  });
});

describe("calendar assign tech busy", () => {
  it('Given the assign answers 409 `tech_busy` for Mike whose Outlet repair is 4:30–5:30 PM and the job is 5:00–6:00 PM, when it lands, then a dialog reads "Mike is busy then" and says Mike has Outlet repair 4:30–5:30 PM and they overlap by 30 min', async () => {
    world.assign = busyAnswer;
    await open();
    await openJob(DRAIN);
    await press(row(MIKE));

    await press(mainButton());

    const words = clean(busy());
    expect(words).toContain("Mike is busy then");
    expect(words).toContain("Mike has Outlet repair 4:30–5:30 PM");
    expect(words).toContain("5:00–6:00 PM");
    expect(words).toContain("overlap by 30 min");
  });

  it('Given that dialog and Dani, Carlos and Sara free in the list, when it shows, then "Free at 5:00 PM" lists Dani, Carlos and Sara; with no free tech the line does not show', async () => {
    world.assign = busyAnswer;
    await open();
    await openJob(DRAIN);
    await press(row(MIKE));
    await press(mainButton());
    const withFree = busy();
    const freeWords = clean(withFree);
    const names = ["Dani", "Carlos", "Sara"].map((name) => buttonIn(withFree, name));
    await press(buttonIn(busy(), "Pick another tech"));
    await press(buttonIn(drawer(), "Cancel"));
    world.free = (jobId) => ({ ok: true, value: freeAnswer(jobId, [mikeBusy]) });

    await openJob(DRAIN);
    await press(row(MIKE));
    await press(mainButton());

    expect(freeWords).toContain("Free at 5:00 PM");
    expect(names.every((one) => one !== undefined)).toBe(true);
    expect(clean(busy())).toContain("Mike is busy then");
    expect(clean(busy())).not.toContain("Free at");
  });

  it("Given the dialog, when the owner presses Pick another tech, then it closes, the drawer stays open with no tech picked, and nothing is sent", async () => {
    world.assign = busyAnswer;
    await open();
    await openJob(DRAIN);
    await press(row(MIKE));
    await press(mainButton());

    await press(buttonIn(busy(), "Pick another tech"));

    expect(busy()).toBeNull();
    expect(drawer()).not.toBeNull();
    expect(rows().some((one) => one.getAttribute("aria-pressed") === "true")).toBe(false);
    expect(clean(mainButton())).toBe("Pick a tech");
    expect(callsOf("assignJob")).toHaveLength(1);
  });

  it("Given the dialog, when the owner presses a free tech's name, then it closes and that tech is picked, and nothing is sent", async () => {
    world.assign = busyAnswer;
    await open();
    await openJob(DRAIN);
    await press(row(MIKE));
    await press(mainButton());

    await press(buttonIn(busy(), "Carlos"));

    expect(busy()).toBeNull();
    expect(row(CARLOS)?.getAttribute("aria-pressed")).toBe("true");
    expect(clean(mainButton())).toBe("Assign to Carlos");
    expect(callsOf("assignJob")).toHaveLength(1);
  });

  it('Given the dialog, when the owner presses "Assign to Mike anyway" (move: "Move to Mike anyway"), then the same call is sent again with `allowOverlap` true, and a 200 closes the dialog and the drawer', async () => {
    world.assign = (input) =>
      input.body?.allowOverlap ? { ok: true, value: { job: {} } } : busyAnswer();
    world.move = (input) =>
      input.body?.allowOverlap
        ? { ok: true, value: { job: {}, techNotified: true } }
        : busyAnswer();
    await open();
    await openJob(DRAIN);
    await press(row(MIKE));
    await press(mainButton());

    await press(buttonIn(busy(), "Assign to Mike anyway"));
    const assignClosed = { dialog: busy(), drawer: drawer() };
    await openJob(LOCK);
    await press(row(MIKE));
    await press(mainButton());
    await press(buttonIn(busy(), "Move to Mike anyway"));

    expect(callsOf("assignJob")).toEqual([
      { params: { jobId: DRAIN }, body: { businessId: A, techId: MIKE, allowOverlap: false } },
      { params: { jobId: DRAIN }, body: { businessId: A, techId: MIKE, allowOverlap: true } },
    ]);
    expect(assignClosed).toEqual({ dialog: null, drawer: null });
    expect(callsOf("takeBackJob")).toEqual([
      { params: { jobId: LOCK }, body: { businessId: A, techId: MIKE, allowOverlap: false } },
      { params: { jobId: LOCK }, body: { businessId: A, techId: MIKE, allowOverlap: true } },
    ]);
    expect(busy()).toBeNull();
    expect(drawer()).toBeNull();
  });
});

describe("calendar assign error", () => {
  it('Given the assign or move answers another error, when it lands, then the drawer stays open, a "Couldn\'t assign the job" banner shows a short reason by code, no tech is picked, the button reads "Pick a tech", and the tech list and calendar are asked again', async () => {
    world.assign = () => failed("job_not_open", 409);
    await open();
    await openJob(DRAIN);
    await press(row(DANI));
    const calendarAsks = callsOf("getCalendar").length;

    await press(mainButton());

    const words = clean(drawer());
    expect(drawer()).not.toBeNull();
    expect(words).toContain("Couldn't assign the job");
    expect(words).toMatch(/changed/i);
    expect(rows().some((one) => one.getAttribute("aria-pressed") === "true")).toBe(false);
    expect(clean(mainButton())).toBe("Pick a tech");
    expect(mainButton()?.hasAttribute("disabled")).toBe(true);
    expect(callsOf("getFreeTechs")).toHaveLength(2);
    expect(callsOf("getCalendar").length).toBeGreaterThan(calendarAsks);
  });

  it("Given the answer is 409 `job_not_open` or `illegal_status_change`, when the banner shows, then the reason says the job changed and to check the calendar; given 400 `validation_failed`, then it says that tech can't take jobs now; given 404, then it says the job is no longer there", async () => {
    world.move = () => failed("illegal_status_change", 409);
    await open();
    await openJob(LOCK);
    await press(row(MIKE));
    await press(mainButton());
    const changed = clean(drawer());
    world.move = () => failed("validation_failed", 400);
    await press(row(MIKE));
    await press(mainButton());
    const cannot = clean(drawer());
    world.move = () => failed("not_found", 404);
    await press(row(SARA));

    await press(mainButton());

    expect(changed).toMatch(/changed/i);
    expect(changed).toMatch(/calendar/i);
    expect(cannot).toMatch(/can't take jobs now/i);
    expect(clean(drawer())).toMatch(/no longer there/i);
  });

  it("Given the call fails with no answer (network), when it lands, then the same banner shows with Try again, which sends the same call again", async () => {
    world.assign = () => failed("service_unavailable");
    await open();
    await openJob(DRAIN);
    await press(row(DANI));
    await press(mainButton());
    const words = clean(drawer());
    world.assign = () => ({ ok: true, value: { job: {} } });

    await press(buttonIn(drawer(), "Try again"));

    expect(words).toContain("Couldn't assign the job");
    expect(callsOf("assignJob")).toEqual([
      { params: { jobId: DRAIN }, body: { businessId: A, techId: DANI, allowOverlap: false } },
      { params: { jobId: DRAIN }, body: { businessId: A, techId: DANI, allowOverlap: false } },
    ]);
  });

  it("Given Try again was pressed, when the answer has not come, then a second Try again sends nothing", async () => {
    world.assign = () => failed("service_unavailable");
    await open();
    await openJob(DRAIN);
    await press(row(DANI));
    await press(mainButton());
    const again = buttonIn(drawer(), "Try again");
    const pending = later();
    world.assign = () => pending.promise;

    act(() => {
      again?.click();
      again?.click();
    });
    await settle();

    expect(callsOf("assignJob")).toHaveLength(2);
    pending.settleWith({ ok: true, value: { job: {} } });
    await settle();
  });

  it("Given the banner shows, when the owner picks a tech, then the banner goes", async () => {
    world.assign = () => failed("job_not_open", 409);
    await open();
    await openJob(DRAIN);
    await press(row(DANI));
    await press(mainButton());
    const before = clean(drawer());

    await press(row(CARLOS));

    expect(before).toContain("Couldn't assign the job");
    expect(clean(drawer())).not.toContain("Couldn't assign the job");
    expect(row(CARLOS)?.getAttribute("aria-pressed")).toBe("true");
  });
});

describe("calendar assign permissions", () => {
  it("Given an owner whose shown business does not grant `job.assign`, when the blocks show, then none has Assign or Move", async () => {
    await open();
    const granted = starter(DRAIN);
    auth.businesses = { [A]: ["job.view_all"], [B]: ["job.view_all", "job.assign"] };
    await open();

    expect(granted).toBeDefined();
    expect(callsOf("getCalendar").at(-1)?.query?.businessId).toBe(A);
    for (const id of [DRAIN, FRESH, LOCK, ROAD, ARRIVED, DONE]) {
      expect(block(id)).toBeDefined();
      expect(starter(id)).toBeUndefined();
    }
  });

  it("Given the drawer is open on business A, when the shown business changes to B and back to A, then the drawer closes, none of A's tech names or address show on B, and it does not open again on A", async () => {
    api.answer = (route, input) => {
      const asked = input as Input;
      if (route === "getCalendar" && asked.query?.businessId === B) {
        const empty: Calendar = {
          timeZone: NEW_YORK,
          from: asked.query.from ?? "2025-12-11",
          days: asked.query.days ?? 1,
          techs: [],
          jobs: [],
        };
        return { ok: true, value: empty };
      }
      return answer(route, input);
    };
    await open();
    await openJob(DRAIN);
    await press(row(DANI));
    const rerender = async () => {
      act(() =>
        root.render(
          <QueryClientProvider client={new QueryClient()}>
            <CalendarPage />
          </QueryClientProvider>,
        ),
      );
      await settle();
    };

    auth.businesses = { [B]: ["job.view_all", "job.assign"] };
    await rerender();
    const onB = clean(document.body);
    const drawerOnB = drawer();
    auth.businesses = { [B]: ["job.view_all", "job.assign"], [A]: ["job.view_all", "job.assign"] };
    await rerender();

    expect(callsOf("getCalendar").some((one) => one.query?.businessId === B)).toBe(true);
    expect(drawerOnB).toBeNull();
    for (const old of ["Bay Ridge · 82nd St", "Dani", "Carlos", "Mike", "Sara"]) {
      expect(onB).not.toContain(old);
    }
    expect(drawer()).toBeNull();
    expect(preview()).toBeNull();
  });

  it("Given the shown business is A, when the drawer asks free techs, assigns or moves, then every call carries business A's id and the job id from A's calendar", async () => {
    await open();
    await openJob(DRAIN);
    await press(row(DANI));
    await press(mainButton());
    await openJob(LOCK);
    await press(row(MIKE));

    await press(mainButton());

    expect(
      callsOf("getFreeTechs").map((one) => [one.query?.businessId, one.params?.jobId]),
    ).toEqual([
      [A, DRAIN],
      [A, LOCK],
    ]);
    expect(changes().map((one) => [one.body?.businessId, one.params?.jobId])).toEqual([
      [A, DRAIN],
      [A, LOCK],
    ]);
  });

  it("Given a free techs, assign or move call that answers 403 or 404, when it lands, then no tech names or job details of the old answer stay on screen beyond the drawer's own job", async () => {
    await open();
    await openJob(DRAIN);
    await press(row(MIKE));
    world.assign = () => failed("not_found", 404);
    world.free = () => failed("permission_denied", 403);

    await press(mainButton());

    const words = clean(drawer());
    expect(drawer()?.querySelector("h2")?.textContent).toBe("Drain cleaning");
    expect(rows()).toEqual([]);
    expect(busy()).toBeNull();
    for (const old of [
      "Free from 3:10 PM",
      "Free all day",
      "Overlaps 30 min",
      "Outlet repair",
      "Carlos",
      "Sara",
      "Mike",
    ]) {
      expect(words).not.toContain(old);
    }
  });
});

// Spec: agent-os/specs/2026-12-18-1930-calendar-assign-header (Drawer header, Customer row,
// Permissions). Design: Assign tech / Drawer 188:9350, Move to another tech / Drawer 188:9768.
/** The line above the drawer's title. */
const eyebrow = () => clean(drawer()?.querySelector("h2")?.previousElementSibling);
const factNames = () => [...(drawer()?.querySelectorAll("dt") ?? [])].map((one) => clean(one));
/** The Customer row's line, or null when there is no Customer row. */
const customerRow = () => {
  const name = [...(drawer()?.querySelectorAll("dt") ?? [])].find(
    (one) => clean(one) === "Customer",
  );
  return name ? clean(name.nextElementSibling) : null;
};

describe("calendar assign drawer header", () => {
  // Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481).
  it('Given an offered job, when the assign drawer opens, then its line says Needs a tech and "offered to 2"', async () => {
    await open();

    await openJob(DRAIN);

    expect(eyebrow()).toBe("#11852 · Needs a tech · offered to 2");
  });

  // Spec: agent-os/specs/2026-12-22-2001-web-today-v4 (a removed tech has an empty name).
  it('Given a job held by a removed tech, when its move drawer shows, then the line and the note say "Removed person"', async () => {
    api.answer = (route, input) => {
      const result = answer(route, input) as { ok: true; value: Calendar };
      if (route !== "getCalendar") return result;
      const techs = result.value.techs.map((one) => (one.id === DANI ? { ...one, name: "" } : one));
      return { ok: true, value: { ...result.value, techs } };
    };
    await open();

    await openJob(LOCK);

    expect(eyebrow()).toBe("#11838 · Accepted · Removed person");
    expect(clean(drawer())).toContain("Removed person gets a push.");
  });

  it('Given the assign drawer of a `new` job #11853 (offeredTo 0), when the answer lands, then the line reads "#11853 · Needs a tech"', async () => {
    await open();

    await openJob(FRESH);

    expect(eyebrow()).toBe("#11853 · Needs a tech");
  });

  it('Given the move drawer of `accepted` job #11838 held by Dani, when the answer lands, then the line reads "#11838 · Accepted · Dani"', async () => {
    await open();

    await openJob(LOCK);

    expect(eyebrow()).toBe("#11838 · Accepted · Dani");
  });

  it("Given the free techs answer is loading or failed, when the drawer shows, then the line reads the status alone, as before", async () => {
    const pending = later();
    world.free = () => pending.promise;
    await open();

    await openJob(DRAIN);
    const loading = eyebrow();
    act(() => pending.settleWith(failed("service_unavailable", 503)));
    await settle();

    expect(loading).toBe("Needs a tech");
    expect(eyebrow()).toBe("Needs a tech");
    expect(clean(drawer())).not.toContain("#11852");
  });
});

describe("calendar assign customer row", () => {
  it('Given customerName "Jordan Patel" and quotedPriceCents 9500, when the drawer shows, then a Customer row under Where reads "Jordan Patel · $95 quoted"', async () => {
    await open();

    await openJob(DRAIN);

    expect(customerRow()).toBe("Jordan Patel · $95 quoted");
    expect(factNames().indexOf("Customer")).toBe(factNames().indexOf("Where") + 1);
  });

  it('Given quotedPriceCents 12550, when the row shows, then the price reads "$125.50 quoted"', async () => {
    world.free = (jobId) => ({
      ok: true,
      value: freeAnswer(jobId, drainTechs(), {
        number: 11852,
        customerName: "Jordan Patel",
        quotedPriceCents: 12550,
        offeredTo: 2,
      }),
    });
    await open();

    await openJob(DRAIN);

    expect(customerRow()).toBe("Jordan Patel · $125.50 quoted");
  });

  it("Given a customer name and no quoted price, when the drawer shows, then the Customer row reads the name only", async () => {
    world.free = (jobId) => ({
      ok: true,
      value: freeAnswer(jobId, drainTechs(), {
        number: 11852,
        customerName: "Jordan Patel",
        quotedPriceCents: null,
        offeredTo: 2,
      }),
    });
    await open();

    await openJob(DRAIN);

    expect(customerRow()).toBe("Jordan Patel");
  });

  it('Given no customer name and quotedPriceCents 30000, when the drawer shows, then the Customer row reads "$300 quoted"', async () => {
    world.free = (jobId) => ({
      ok: true,
      value: freeAnswer(jobId, lockTechs(), {
        number: 11838,
        customerName: null,
        quotedPriceCents: 30000,
        offeredTo: 0,
      }),
    });
    await open();

    await openJob(LOCK);

    expect(customerRow()).toBe("$300 quoted");
  });

  it("Given no customer name and no quoted price, or the answer is loading or failed, when the drawer shows, then no Customer row shows", async () => {
    const pending = later();
    await open();

    await openJob(FRESH);
    const neither = customerRow();
    await press(buttonIn(drawer(), "Cancel"));
    world.free = () => pending.promise;
    await openJob(DRAIN);
    const loading = customerRow();
    act(() => pending.settleWith(failed("service_unavailable", 503)));
    await settle();

    expect(neither).toBeNull();
    expect(loading).toBeNull();
    expect(customerRow()).toBeNull();
    expect(factNames()).toContain("Where");
  });
});

describe("calendar assign header permissions", () => {
  it("Given the shown business is A, when the drawer reads the header, then it comes from the free techs call with business A's id; a 403 or 404 shows no number, customer or price", async () => {
    await open();

    await openJob(DRAIN);
    const shown = eyebrow();
    await press(buttonIn(drawer(), "Cancel"));
    world.free = () => failed("permission_denied", 403);
    await openJob(DRAIN);
    const refused = clean(drawer());
    await press(buttonIn(drawer(), "Cancel"));
    world.free = () => failed("not_found", 404);
    await openJob(DRAIN);

    expect(shown).toBe("#11852 · Needs a tech · offered to 2");
    expect(callsOf("getFreeTechs")[0]).toEqual({
      params: { jobId: DRAIN },
      query: { businessId: A },
    });
    for (const words of [refused, clean(drawer())]) {
      expect(words).toContain("Needs a tech");
      expect(words).not.toMatch(/#11852|Jordan Patel|\$95|offered to 2/);
    }
  });
});

// Spec: agent-os/specs/2026-12-22-2306-removed-person-assign (B466)
describe("calendar assign an erased tech", () => {
  /** The API answers "" for a person who was erased (`jobs.free_techs`). */
  const erase = (techId: string) => {
    world.free = (jobId) => {
      const techs = jobId === LOCK ? lockTechs() : drainTechs();
      return {
        ok: true,
        value: freeAnswer(
          jobId,
          techs.map((one) => (one.id === techId ? { ...one, name: "" } : one)),
        ),
      };
    };
  };

  it('Given a free tech whose name the API answers as "", when the owner picks them in the calendar\'s Assign drawer, then the row reads "Removed person", the button "Assign to Removed person", the note names them and the preview block reads "Removed person · 5:00 PM · preview"', async () => {
    erase(DANI);
    await open();
    await openJob(DRAIN);

    await press(row(DANI));

    expect(clean(row(DANI))).toContain("Removed person");
    expect(clean(mainButton())).toBe("Assign to Removed person");
    expect(clean(drawer())).toContain("Removed person gets a push");
    expect(clean(preview())).toContain("Removed person · 5:00 PM · preview");
  });

  it('Given a busy tech whose name the API answers as "", when the assign answers 409 `tech_busy`, then the check reads "Removed person is busy then", its text names them and the button before the safe one is "Assign to Removed person anyway" (B549, before: the last)', async () => {
    erase(MIKE);
    world.assign = busyAnswer;
    await open();
    await openJob(DRAIN);
    await press(row(MIKE));

    await press(mainButton());

    expect(clean(busy())).toContain("Removed person is busy then");
    expect(clean(busy())).toContain("Removed person has Outlet repair 4:30–5:30 PM");
    expect(clean([...(busy()?.querySelectorAll("button") ?? [])].at(-2))).toBe(
      "Assign to Removed person anyway",
    );
  });

  it('Given another tech is busy and the tech with no name is free, when the check shows, then their button reads "Removed person"', async () => {
    erase(DANI);
    world.assign = busyAnswer;
    await open();
    await openJob(DRAIN);
    await press(row(MIKE));

    await press(mainButton());

    expect(clean(busy())).toContain("Mike is busy then");
    expect(buttonIn(busy(), "Removed person")).toBeDefined();
  });

  it('Given a job to move and a tech whose name the API answers as "", when the owner picks them, then the button reads "Move to Removed person"', async () => {
    erase(MIKE);
    await open();
    await openJob(LOCK);

    await press(row(MIKE));

    expect(clean(mainButton())).toBe("Move to Removed person");
  });
});

// Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules
describe("calendar assign a job with no address (B531)", () => {
  it("Given a job with no address, when the web assign drawer opens, then there is no Where row", async () => {
    world.jobs = thursday().map((one) => (one.id === DRAIN ? { ...one, address: "" } : one));
    await open();

    await openJob(DRAIN);

    expect(factNames()).toEqual(["When", "Customer"]);
  });
});
