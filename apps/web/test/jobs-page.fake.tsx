// The web Jobs page (B345) in happy-dom: a fake API and signed in person, the design's jobs, and
// ways to find and press things. Never shipped. A test file mocks the api and the auth door with
// `fakeApi` and `fakeAuth` from here, and passes the page in.
// Assumed markup: views are radios (`Segmented`); a job is a `<tr>` with no `<th>`, or a `<li>` under
// 900 px; its first button is the open button (`DataTable`); the drawers are `role="dialog"`. The job's
// panel beside the page (B374) may be a `role="region"` named by its title instead.
import type {
  CorrectionPreview,
  FreeTech,
  JobDetail,
  JobsTableRow,
  UnpaidInvoice,
} from "@jovi/shared";
import { DRAWER_ROOM } from "@jovi/ui/web";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cloneElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { vi } from "vitest";
import { CHICAGO, tablePage, tableRow } from "./jobs-table.fake";

export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const B = "0193b6a0-7c00-7000-8000-00000000000b";
export const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a1";
export const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
export const MIKE = "0193b6a0-7c00-7000-8000-0000000000a3";
export const CARLOS_PHONE = "+13125550142";
export const OWNER = ["job.view_all", "customer.view", "job.assign", "team.manage"];
/** 2:10 PM on Tuesday 2026-12-22 in Chicago (CST, UTC-6), the time in the design. */
export const NOW = "2026-12-22T20:10:00.000Z";

type Body = Record<string, unknown>;
type Input = Record<string, Body>;

export const ok = (value: unknown) => ({ ok: true, value });
export const failed = (code: string) => ({ ok: false, error: { code } });
export const page = (...args: Parameters<typeof tablePage>) => ok(tablePage(...args));
export const never = () => new Promise(() => undefined);
/** An answer the test gives by hand. */
export function later() {
  let answer: (result: unknown) => void = () => undefined;
  const promise = new Promise((resolve) => {
    answer = resolve;
  });
  return { promise, answer };
}

export const api = {
  /** The body of every `searchJobsTable`, in order. */
  asked: [] as Body[],
  /** Every call, in order. */
  sent: [] as { id: string; method: string; path: string; input: Input }[],
  /** Answers by route id; the ones below stand unless a test sets its own. */
  answers: {} as Record<string, (input: Input) => unknown>,
  table: (_body: Body): unknown => undefined,
  /** The jobs of its last answer. */
  rows: [] as JobsTableRow[],
};
export const auth = { businesses: {} as Record<string, string[]>, userId: null as string | null };

const calendar = (input: Input) =>
  ok({
    timeZone: CHICAGO,
    from: input.query?.from,
    days: 1,
    techs: [
      { id: CARLOS, name: "Carlos Mendez" },
      { id: DANI, name: "Dani" },
      { id: MIKE, name: "Mike Tan" },
    ],
    jobs: [],
  });

export const fakeApi = {
  getApi: () => ({
    call: async (route: { id: string; method: string; path: string }, input: Input) => {
      api.sent.push({ id: route.id, method: route.method, path: route.path, input });
      if (route.id === "searchJobsTable") {
        api.asked.push(input.body ?? {});
        const answer = await api.table(input.body ?? {});
        api.rows =
          (answer as { value?: { items: JobsTableRow[] } } | undefined)?.value?.items ?? [];
        return answer;
      }
      const answer = api.answers[route.id];
      if (answer) return answer(input);
      if (route.id === "getCalendar") return calendar(input);
      if (route.id === "listJobTypes") return ok({ jobTypes: [] });
      if (route.id === "getJobDetail") return never();
      return failed("not_found");
    },
  }),
};
export const fakeAuth = {
  useBusinesses: () => auth.businesses,
  useUserId: () => auth.userId,
};

let next = 0;
/** Omar's job: accepted by Dani, today at 5:15 PM, quoted $130, nothing to do. */
export function job(parts: Partial<JobsTableRow> = {}): JobsTableRow {
  next += 1;
  return tableRow({
    id: `0193b6a0-7c00-7000-8000-${String(next).padStart(12, "0")}`,
    businessId: A,
    number: 1000 + next,
    status: "accepted",
    urgent: false,
    jobType: { name: "Rekey, 2 locks", icon: "key" },
    customerId: "0193b6a0-7c00-7000-8000-0000000000c1",
    customerName: "Omar Haddad",
    address: "5 Hill Dr",
    techId: DANI,
    techName: "Dani Reyes",
    start: "2026-12-22T23:15:00.000Z",
    closedAt: null,
    amountCents: null,
    paymentMethod: null,
    unpaidInvoice: null,
    quotedPriceCents: 13_000,
    ...parts,
  });
}

/** Kevin's job: no tech, today at 3:00 PM, in 50 minutes. */
export const kevin = (parts: Partial<JobsTableRow> = {}) =>
  job({
    status: "new",
    needsYou: "no_tech",
    customerName: "Kevin Brooks",
    jobType: { name: "Car key", icon: "car" },
    address: "88 Elm St",
    techId: null,
    techName: null,
    start: "2026-12-22T21:00:00.000Z",
    quotedPriceCents: 15_000,
    ...parts,
  });

/** Linda's job: Carlos is on the way, 40 minutes late. */
export const linda = (parts: Partial<JobsTableRow> = {}) =>
  job({
    status: "on_the_way",
    needsYou: "late",
    customerName: "Linda Park",
    jobType: { name: "Smart lock install", icon: "lock" },
    address: "410 Lake Ave",
    techId: CARLOS,
    techName: "Carlos Mendez",
    techPhone: CARLOS_PHONE,
    start: "2026-12-22T19:30:00.000Z",
    lateSince: "2026-12-22T19:30:00.000Z",
    quotedPriceCents: 32_000,
    ...parts,
  });

/** Grace's job before it was closed: Carlos arrived on Saturday and never closed it. */
export const grace = (parts: Partial<JobsTableRow> = {}) =>
  job({
    status: "arrived",
    needsYou: "not_closed",
    customerName: "Grace Kim",
    jobType: { name: "Lock change", icon: "lock" },
    address: "7 Cedar Ct",
    techId: CARLOS,
    techName: "Carlos Mendez",
    techPhone: CARLOS_PHONE,
    start: "2026-12-19T20:00:00.000Z",
    quotedPriceCents: 9_500,
    ...parts,
  });

export const doneJob = (parts: Partial<JobsTableRow> = {}) =>
  job({
    status: "done",
    customerName: "James Carter",
    jobType: { name: "Rekey, 4 locks", icon: "key" },
    address: "23 Pine Rd",
    techId: MIKE,
    techName: "Mike Tan",
    start: "2026-12-22T15:00:00.000Z",
    closedAt: "2026-12-22T16:00:00.000Z",
    quotedPriceCents: null,
    amountCents: 24_000,
    paymentMethod: "cash",
    ...parts,
  });

let nextInvoice = 1041;
/** A sent invoice that is not marked paid: $95.00, or this total. */
export function unpaidInvoice(totalCents = 9_500): UnpaidInvoice {
  nextInvoice += 1;
  const id = `0193b6a0-7c00-7000-8000-${String(nextInvoice).padStart(12, "0")}`;
  return { id, number: nextInvoice, totalCents };
}

/** Grace's job as in the design: done on Saturday, its $95.00 invoice still unpaid (B373). */
export const unpaidGrace = (parts: Partial<JobsTableRow> = {}) =>
  grace({
    status: "done",
    needsYou: "unpaid",
    techPhone: null,
    closedAt: "2026-12-19T21:00:00.000Z",
    quotedPriceCents: null,
    amountCents: 9_500,
    paymentMethod: "check",
    unpaidInvoice: unpaidInvoice(),
    ...parts,
  });

export const canceledJob = (parts: Partial<JobsTableRow> = {}) =>
  job({
    status: "canceled",
    customerName: "Tom Becker",
    jobType: { name: "Door repair", icon: "door" },
    address: "61 Main St",
    techId: MIKE,
    techName: "Mike Tan",
    start: "2026-12-21T17:00:00.000Z",
    quotedPriceCents: null,
    ...parts,
  });

/** The 8 jobs of design/v4/jobs-table.png, in the API's order. */
export const designJobs = () => [
  kevin(),
  linda(),
  unpaidGrace(),
  doneJob(),
  doneJob({
    customerName: "Sarah Miller",
    start: "2026-12-22T16:30:00.000Z",
    amountCents: 18_500,
  }),
  job(),
  canceledJob(),
  doneJob({ customerName: "Ana Lopez", start: "2026-12-21T22:15:00.000Z", amountCents: 41_000 }),
];

/** Done jobs of today, named "Customer 1" and on. */
export const manyJobs = (count: number, from = 1) =>
  Array.from({ length: count }, (_, i) => doneJob({ customerName: `Customer ${from + i}` }));

/** 40 jobs: 25 with cursor "c2", then the last 15. The rows are the same on every read. */
export function fortyJobs() {
  const all = manyJobs(40);
  const group = { day: "2026-12-22", jobs: 40, totalCents: 960_000 };
  const parts = { totals: { jobs: 40 }, allJobs: 40, groups: [group] };
  return (body: Body) =>
    body.cursor === "c2"
      ? page(all.slice(25), parts)
      : page(all.slice(0, 25), { ...parts, nextCursor: "c2" });
}

export let host: HTMLElement;
let root: Root;
let client: QueryClient;
let shownPage: ReactElement;

/** Long enough for the panel to open and take the focus (two frames of 16 ms). */
export async function settle() {
  for (let i = 0; i < 9; i += 1) await wait(5);
}

export async function wait(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

/** happy-dom answers matchMedia from this width, and tells listeners when it changes. */
export function setWindowWidth(width: number) {
  const { happyDOM } = window as unknown as {
    happyDOM: { setViewport: (size: { width: number }) => void };
  };
  act(() => {
    // happy-dom misses the first change of a query that already matched; a resize syncs it.
    window.dispatchEvent(new Event("resize"));
    happyDOM.setViewport({ width });
  });
}

// A `tel:` link must not take the test window away. Only links: a canceled click un-picks a radio.
const stayHere = (event: Event) => {
  if ((event.target as Element | null)?.closest?.("a")) event.preventDefault();
};

/** Call in `beforeEach`: a clean API, the owner of business A, a wide window, 2:10 PM. */
export function setUp() {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  api.asked.length = 0;
  api.sent.length = 0;
  api.answers = {};
  api.table = () => page([job()]);
  auth.businesses = { [A]: OWNER };
  auth.userId = null;
  setWindowWidth(1440);
  document.addEventListener("click", stayHere);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
}

/** Call in `afterEach`. */
export function tearDown() {
  act(() => root.unmount());
  host.remove();
  document.removeEventListener("click", stayHere);
  vi.unstubAllEnvs();
  vi.useRealTimers();
}

/**
 * Call in `beforeAll` with the page: its first opening runs cold code, about twice as slow as the next
 * ones. Here, not in the first test's time (B362, B516). It checks nothing: every test opens its own.
 */
export async function openOnce(node: ReactElement) {
  setUp();
  await open(node);
  tearDown();
}

export async function open(node: ReactElement) {
  shownPage = node;
  await renderAgain();
}

/** Renders the page again, as after a change of the signed in person's businesses. */
export async function renderAgain() {
  await act(async () => {
    // A copy: React skips an element it has already rendered, so the page would not read again.
    root.render(
      <QueryClientProvider client={client}>{cloneElement(shownPage)}</QueryClientProvider>,
    );
  });
  await settle();
}

/** Throws the page away and opens it from scratch, with nothing held. */
export async function openFresh(node: ReactElement) {
  act(() => root.unmount());
  root = createRoot(host);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await open(node);
}

/** Everything the page's cache holds now, as text: a secret must leave it. */
export const cached = () =>
  JSON.stringify([
    client
      .getQueryCache()
      .getAll()
      .map((one) => one.state.data),
    client
      .getMutationCache()
      .getAll()
      .map((one) => [one.state.data, one.state.variables]),
  ]);

/** Every jobs query reads again, as after any change on the page. */
export async function readAgain() {
  await act(async () => {
    await client.invalidateQueries({ queryKey: ["jobs"] });
  });
  await settle();
}

export const words = (one: Element | null | undefined) =>
  one?.textContent?.replace(/\s+/g, " ").trim() ?? "";
/** Everything on screen, the drawers too. */
export const shown = () => words(document.body);
/** The text each element holds itself (not its children's), in order. */
export const lines = (one: Element | null | undefined): string[] =>
  (one ? [one, ...one.querySelectorAll("*")] : [])
    .map((node) =>
      [...node.childNodes]
        .filter((child) => child.nodeType === Node.TEXT_NODE)
        .map((child) => child.textContent)
        .join("")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((text) => text !== "");

/** The first Badge in this part: its status word (a panel's head adds the number after it), its dot's
 * tone, and if the dot is a ring (B481). */
export function badgeIn(scope: Element | null | undefined) {
  const dot = scope?.querySelector('[aria-hidden="true"][class*="-status-"]');
  const look = dot?.getAttribute("class") ?? "";
  return {
    words: words(dot?.parentElement).split(" #")[0],
    tone: /-status-(success|warning|danger|info|neutral)\b/.exec(look)?.[1],
    hollow: !look.includes("bg-status-"),
  };
}
/** What `badgeIn` finds for each status: the table "One word per status". */
export const STATUS_BADGES = {
  new: { words: "Needs a tech", tone: "warning", hollow: false },
  offered: { words: "Needs a tech", tone: "warning", hollow: false },
  accepted: { words: "Accepted", tone: "neutral", hollow: false },
  on_the_way: { words: "On the way", tone: "info", hollow: true },
  arrived: { words: "Arrived", tone: "info", hollow: false },
  done: { words: "Done", tone: "success", hollow: false },
  canceled: { words: "Canceled", tone: "danger", hollow: false },
} as const;
export const STATUSES = Object.keys(STATUS_BADGES) as (keyof typeof STATUS_BADGES)[];

export const named = (scope: ParentNode, name: string) =>
  [...scope.querySelectorAll("button")].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
export const button = (name: string) => named(document, name);
/** A drawer or the job's panel, dimmed or beside the page. */
export const PANEL = '[role="dialog"], [role="region"][aria-labelledby]';
export const dialog = () => document.querySelector<HTMLElement>(PANEL);
/** Is this the one shared panel (`@jovi/ui/web` Drawer, 560 px wide)? */
export const isShared = (panel: Element | null) => panel?.classList.contains("w-[560px]") ?? false;
/** What dims the page behind a panel. */
export const dimmed = () => document.querySelector<HTMLElement>('[class*="bg-text-primary/40"]');
/** The element of the page that keeps the panel's room free. */
export const roomIn = (page: Element) =>
  [page, ...page.querySelectorAll("*")].find((one) =>
    DRAWER_ROOM.split(" ").every((name) => one.classList.contains(name)),
  );
export const room = () => roomIn(host);
/** Presses the dimmed page, as a mouse does. */
export async function pressDimmed() {
  act(() => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      dimmed()?.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    }
  });
  await settle();
}
/** The check over a panel ("Dani is busy then"), found by its title's words. */
export const checkOf = (title: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]')].find((one) =>
    words(one.querySelector("h2")).includes(title),
  );
/** Is this the one shared check (`@jovi/ui/web` Dialog)? */
export const isSharedCheck = (check: Element | null | undefined) =>
  check?.classList.contains("rounded-sheet") ?? false;
/** Presses here as a mouse does. A real press sends all of these; a click alone closes nothing. */
export async function pressAt(target: Element | null | undefined) {
  if (!target) throw new Error("Nothing to press at");
  const init = { bubbles: true, cancelable: true, button: 0 };
  act(() => {
    target.dispatchEvent(new PointerEvent("pointerdown", { ...init, pointerType: "mouse" }));
    target.dispatchEvent(new MouseEvent("mousedown", init));
    target.dispatchEvent(new PointerEvent("pointerup", { ...init, pointerType: "mouse" }));
    target.dispatchEvent(new MouseEvent("mouseup", init));
    target.dispatchEvent(new MouseEvent("click", init));
  });
  await settle();
}
/** Presses the dimmed page beside a check: what is around its card lies over everything. */
export const pressBeside = (check: Element | undefined) => pressAt(check?.parentElement);
export async function escapeIn(target: HTMLElement | undefined) {
  if (!target) throw new Error("Nothing to press Escape in");
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
  });
  await settle();
}
export const inDialog = (name: string) => {
  const panel = dialog();
  return panel ? named(panel, name) : undefined;
};

/** The answer of `getFreeTechs`: Dani and Mike are free all day. */
export const freeTechs = ({ params }: Input) =>
  ok({
    jobId: params?.jobId,
    timeZone: CHICAGO,
    start: "2026-12-22T21:00:00.000Z",
    minutes: 60,
    techs: [
      { id: DANI, name: "Dani" },
      { id: MIKE, name: "Mike" },
    ].map((tech) => ({
      ...tech,
      current: false,
      overlapMinutes: 0,
      freeFrom: null,
      freeUntil: null,
      jobsThatDay: 0,
      clashes: [],
    })),
    job: { number: 1001, customerName: null, quotedPriceCents: null, offeredTo: 0 },
  });
/** One tech of `getFreeTechs`: free all day, no job yet. */
export const tech = (id: string, name: string, parts: Partial<FreeTech> = {}): FreeTech => ({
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
/** `getFreeTechs` with these techs, in this order; the job is at 3:00 PM for an hour. */
export const techsAnswer =
  (...techs: FreeTech[]) =>
  ({ params }: Input) =>
    ok({
      jobId: params?.jobId,
      timeZone: CHICAGO,
      start: "2026-12-22T21:00:00.000Z",
      minutes: 60,
      techs,
      job: { number: 1001, customerName: null, quotedPriceCents: null, offeredTo: 0 },
    });

/** The detail the API gives for a table row, with nothing more filled in. */
export const detailOf = (row: JobsTableRow, parts: Partial<JobDetail> = {}): JobDetail => ({
  id: row.id,
  number: row.number,
  businessId: row.businessId,
  status: row.status,
  urgent: row.urgent,
  scheduledAt: row.start,
  createdAt: "2026-12-22T19:48:00.000Z",
  leadSource: null,
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  durationMinutes: 60,
  jobType: { ...row.jobType, priceMinCents: null, priceMaxCents: null, durationMinutes: 60 },
  techId: row.techId,
  techName: row.techName,
  quotedPriceCents: row.quotedPriceCents,
  jobPercent: null,
  customer: {
    id: row.customerId,
    name: row.customerName,
    phone: "+15128702291",
    address: row.address ?? "",
    notes: null,
  },
  customFieldList: [],
  timeline: [
    { fromStatus: null, toStatus: "new", byName: "Avi Cohen", at: "2026-12-22T19:48:00.000Z" },
  ],
  openOffers: [],
  declinedTechIds: [],
  givenBack: null,
  ...parts,
});
/** `getJobDetail` for these rows, each with the same parts. */
export const detailsOf =
  (rowsNow: JobsTableRow[], parts: Partial<JobDetail> = {}) =>
  ({ params }: Input) => {
    const row = rowsNow.find((one) => one.id === params?.jobId);
    return row ? ok({ job: detailOf(row, parts) }) : failed("not_found");
  };
/** `previewJobPercent`: the job follows 35%. */
export const sharePreview = ({ params }: Input) =>
  ok({
    preview: {
      jobId: params?.jobId,
      jobPercent: null,
      followPercent: 35,
      techName: null,
      percent: 35,
      quotedPriceCents: 15_000,
      partsCents: 0,
      split: null,
    },
  });
/** `previewJobCorrection` with this saved money. The numbers don't add up on purpose: the app
 * must show them as sent, never its own sum. */
export const moneyPreview = (parts: Partial<CorrectionPreview> = {}): CorrectionPreview => ({
  techPercent: 35,
  partsCents: 1_200,
  paidTo: "tech",
  now: {
    amountCents: 18_500,
    techShareCents: 7_255,
    businessShareCents: 11_246,
    businessKeepsCents: 11_047,
  },
  after: null,
  ...parts,
});

/** The panel's part under this heading. Assumed: a `<section>` with an `h2` or `h3`. */
export const section = (title: string) =>
  [...(dialog()?.querySelectorAll<HTMLElement>("section") ?? [])].find(
    (one) => words(one.querySelector("h2, h3")) === title,
  );
/** The names of the panel's parts, from the top. */
export const sections = () =>
  [...(dialog()?.querySelectorAll("section") ?? [])].map((one) =>
    words(one.querySelector("h2, h3")),
  );
/** The panel's action bar, first to last. */
export const footerButtons = () =>
  [...(dialog()?.querySelectorAll("footer button") ?? [])].map((one) => words(one));

const WHO = "Who can take it";
const assignButtons = (scope: ParentNode) =>
  [...scope.querySelectorAll("button")].filter((one) => /^Assign( |$)/.test(words(one)));
/** The part of Who can take it that holds one Assign button and no other. */
function rowAround(assign: HTMLElement): HTMLElement {
  let row = assign;
  while (
    row.parentElement &&
    row.parentElement !== section(WHO) &&
    assignButtons(row.parentElement).length === 1
  ) {
    row = row.parentElement;
  }
  return row;
}
/** Every tech in Who can take it, from the top, with the Assign button. */
const techs = () => {
  const part = section(WHO);
  return (part ? assignButtons(part) : []).map((assign) => ({ assign, row: rowAround(assign) }));
};
export const techRows = () => techs().map(({ row }) => words(row));
export const techRow = (name: string) => techRows().find((one) => one.includes(name));
/** A tech's Assign button; undefined when the panel does not offer it. */
export const assignTo = (name: string) =>
  techs().find(({ row }) => words(row).includes(name))?.assign;

export const views = () => [...host.querySelectorAll<HTMLElement>('[role="radio"]')];
export const view = (name: string) => views().find((one) => words(one).startsWith(name));
export const pickedView = () =>
  views()
    .filter((one) => one.getAttribute("aria-checked") === "true")
    .map(words);

/** The job rows in order, table or cards, without the bands. */
export const rows = () =>
  [...host.querySelectorAll<HTMLElement>("tbody tr, li")].filter(
    (one) => one.querySelector("th") === null && one.querySelector("button") !== null,
  );
export const rowOf = (text: string): HTMLElement => {
  const row = rows().find((one) => words(one).includes(text));
  if (!row) throw new Error(`No job row with "${text}"`);
  return row;
};
const COLUMNS = { job: 0, when: 1, tech: 2, status: 3, amount: 4, action: 5 };
/** The lines of one cell of a table row. */
export const cell = (row: Element, column: keyof typeof COLUMNS) =>
  lines(row.querySelectorAll("td")[COLUMNS[column]]);
/** The way into the job, not the box the line is chosen with (B927). */
export const openButton = (row: Element) =>
  row.querySelector<HTMLButtonElement>(':not([data-more]) > button:not([role="checkbox"])');
/** Each band as [title, "3 jobs, $565.00"]. */
export const bands = () =>
  [...host.querySelectorAll('tbody th[scope="rowgroup"]')].map((one) => lines(one));

export async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("Nothing to press");
  act(() => target.click());
  await settle();
}

export async function pressEscape() {
  act(() => {
    dialog()?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
  });
  await settle();
}

export const searchBox = () =>
  host.querySelector<HTMLInputElement>('input[placeholder="Search jobs, customers, phone"]');

export function type(text: string) {
  const input = searchBox();
  if (!input) throw new Error("No search box");
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setValue?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** Types and waits for the search to be asked. */
export async function search(text: string) {
  type(text);
  await wait(300);
  await settle();
}

/** Opens the Filter jobs drawer, presses each choice and closes it. */
export async function filterBy(...choices: string[]) {
  await press(button("Filters"));
  // The job's drawer can be open too.
  const drawer = () =>
    [...document.querySelectorAll('[role="dialog"]')].find((one) =>
      words(one).includes("Filter jobs"),
    ) ?? document.createElement("div");
  for (const choice of choices) await press(named(drawer(), choice));
  await press(named(drawer(), "Close"));
}

export const lastAsk = () => api.asked.at(-1) ?? {};
export const sentTo = (id: string) => api.sent.filter((one) => one.id === id);
