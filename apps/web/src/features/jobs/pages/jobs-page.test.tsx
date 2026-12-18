// Spec: agent-os/specs/2026-12-15-0030-web-jobs-table (Table, States, Permissions).
// Design: design/web/03-jobs-and-customers-owner-and-dispatcher (Jobs list, Loading, Error, Empty,
// Offline). JobsPanel is the page without hooks: data and state come in as props.
// Assumed props: `page` (the search answer), `state` (JobsPageState), `timeZone`, `techs`,
// `filters` (NO_FILTERS), `search`, `pageNumber` (1 based), `selectedId`, `filtersOpen` and the
// handlers below. Assumed markup: body rows are `<tr>` in `<tbody>`; the urgent mark reads
// "Urgent" (text, aria-label or title).
import type { JobListItem, JobSearchPage } from "@jovi/shared";
import type { ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { wordsOn } from "../../../../test/react-tree";
import { JobsPanel } from "..";
import type { JobDetailView } from "../hooks/use-job-detail";
import { type JobsPageState, jobsState, NO_FILTERS, withStatus, withTech } from "../jobs";

type PanelProps = ComponentProps<typeof JobsPanel>;

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const NAOMI = "0193b6a0-7c00-7000-8000-0000000000a4";
const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000c1";

let next = 0;
const job = (parts: Partial<JobListItem> = {}): JobListItem => {
  next += 1;
  return {
    id: `0193b6a0-7c00-7000-8000-${String(next).padStart(12, "0")}`,
    businessId: BUSINESS,
    number: 1001,
    status: "accepted",
    urgent: false,
    jobType: { name: "Car lockout", icon: "car" },
    customerId: CUSTOMER,
    customerName: "Jordan Lee",
    address: "1 Main St",
    techId: NAOMI,
    techName: "Naomi",
    start: "2026-12-15T16:00:00.000Z",
    closedAt: null,
    amountCents: null,
    paymentMethod: null,
    ...parts,
  };
};

const DRAIN = () =>
  job({
    status: "done",
    jobType: { name: "Drain cleaning", icon: "wrench" },
    address: "5925 Belmont Ave",
    customerName: "Alexandra Montgomery-Williams",
    techName: "Naomi",
    closedAt: "2026-12-15T20:10:00.000Z",
    amountCents: 24_500,
    paymentMethod: "cash",
  });

const answer = (
  items: JobListItem[],
  totals = { jobs: items.length, amountCents: 0 },
  nextCursor: string | null = null,
): JobSearchPage => ({
  items,
  nextCursor,
  totals: items.length > 0 || totals.jobs > 0 ? [{ businessId: BUSINESS, ...totals }] : [],
});

const noop = () => undefined;
const props = (overrides: Partial<PanelProps> = {}): PanelProps =>
  ({
    page: answer([DRAIN()]) as JobSearchPage | undefined,
    state: "ready" as JobsPageState,
    timeZone: "America/Chicago",
    techs: [],
    filters: NO_FILTERS,
    search: "",
    pageNumber: 1,
    selectedId: null,
    detail: { state: "loading" } as JobDetailView,
    correction: { shown: false },
    filtersOpen: false,
    onSearch: noop,
    onFilters: noop,
    onReset: noop,
    onOpenFilters: noop,
    onCloseFilters: noop,
    onSelect: noop,
    onCloseJob: noop,
    onBack: noop,
    onAhead: noop,
    onRetry: noop,
    onClearFilters: noop,
    ...overrides,
  }) as PanelProps;

const page = (overrides: Partial<PanelProps> = {}) =>
  renderToString(<JobsPanel {...props(overrides)} />);

/** Readable words of each table body row, in order. */
const tableRows = (html: string) =>
  [
    ...(html.match(/<tbody\b[^>]*>(.*?)<\/tbody>/s)?.[1] ?? "").matchAll(
      /<tr\b[^>]*>(.*?)<\/tr>/gs,
    ),
  ].map((match) => wordsOn(match[0] ?? ""));

/** Page text without tags, spaces collapsed. */
const plain = (html: string) =>
  wordsOn(html.replace(/\s(?:placeholder|aria-label|alt|title)="[^"]*"/g, ""))
    .join(" ")
    .replace(/\s+/g, " ");

/** A job number as shown ("#" and the number): built, never written, so the raw hex color
 * check skips it (learnings, PR 280). A declaration, so test names above can use it. */
function jobNumber(n: number) {
  return `#${n}`;
}

/** Words of the header row's cells, in order. */
const headerCells = (html: string) =>
  [
    ...(html.match(/<thead\b[^>]*>(.*?)<\/thead>/s)?.[1] ?? "").matchAll(
      /<th\b[^>]*>(.*?)<\/th>/gs,
    ),
  ].map((match) => wordsOn(match[0] ?? "").join(" "));

/** Words of each body row's first cell, in order. */
const firstCells = (html: string) =>
  [
    ...(html.match(/<tbody\b[^>]*>(.*?)<\/tbody>/s)?.[1] ?? "").matchAll(
      /<tr\b[^>]*>\s*<td\b[^>]*>(.*?)<\/td>/gs,
    ),
  ].map((match) => wordsOn(match[0] ?? "").join(" "));

/** The open drawer's title (the shared Drawer's <h2> inside role="dialog"). */
const drawerTitle = (html: string) =>
  wordsOn(
    html.slice(html.indexOf('role="dialog"')).match(/<h2\b[^>]*>(.*?)<\/h2>/s)?.[0] ?? "",
  ).join(" ");

const view = (parts: { hasData: boolean; errorCode: string | null; online?: boolean }) => ({
  isPending: false,
  isEmpty: false,
  online: true,
  ...parts,
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("jobs page table", () => {
  it('Given a search answer with one done job (Drain cleaning, 5925 Belmont Ave, Alexandra Montgomery-Williams, tech Naomi, $245.00), when the page shows, then its row reads the job type with the address under it, the customer, the tech, the Done pill and "$245.00"', () => {
    const html = page({ page: answer([DRAIN()], { jobs: 1, amountCents: 24_500 }) });

    const [row] = tableRows(html);

    const at = [
      "Drain cleaning",
      "5925 Belmont Ave",
      "Alexandra Montgomery-Williams",
      "Naomi",
      "Done",
      "$245.00",
    ].map((word) => row?.indexOf(word) ?? -1);
    expect(at.every((index) => index > -1)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it('Given a job no one has taken, when its row shows, then the Technician cell reads "No technician assigned" and Total reads "—"', () => {
    const open = job({ status: "new", techId: null, techName: null });

    const [row] = tableRows(page({ page: answer([open]) }));

    expect(row).toContain("No technician assigned");
    expect(row).toContain("—");
  });

  it('Given a job whose customer name and address are null (hidden by the API), when its row shows, then both read "—"', () => {
    const hidden = job({ customerName: null, address: null, status: "done", amountCents: 9_900 });

    const [row] = tableRows(page({ page: answer([hidden]) }));

    expect(row?.filter((word) => word === "—")).toHaveLength(2);
    expect(row).toContain("$99.00");
  });

  it('Given a job starting 2026-12-16 03:30 UTC in a business in America/Chicago, when its row shows, then the start reads "Dec 15, 9:30 PM", whatever the browser\'s time zone', () => {
    vi.stubEnv("TZ", "Asia/Tokyo");
    const late = job({ start: "2026-12-16T03:30:00.000Z" });

    const [row] = tableRows(page({ page: answer([late]), timeZone: "America/Chicago" }));

    expect(row?.join(" ")).toContain("Dec 15, 9:30 PM");
  });

  it("Given an urgent job, when its row shows, then it carries the urgent mark", () => {
    const [urgent] = tableRows(page({ page: answer([job({ urgent: true })]) }));
    const [calm] = tableRows(page({ page: answer([job({ urgent: false })]) }));

    expect(urgent).toContain("Urgent");
    expect(calm).not.toContain("Urgent");
  });

  it('Given totals of 12 jobs and $2,980.00 done, when the page shows, then the count reads "12 jobs · $2,980.00 total"', () => {
    const html = page({ page: answer([DRAIN()], { jobs: 12, amountCents: 298_000 }) });

    expect(plain(html)).toContain("12 jobs · $2,980.00 total");
  });
});

describe("jobs page long content and chips", () => {
  it('Given a long customer name and address, when its row shows, then each sits on one line cut with "…"', () => {
    const long = "Alexandra Montgomery-Williams of the Lakeshore Property Group";
    const html = page({ page: answer([job({ customerName: long, address: `${long} Ave` })]) });

    const cells = [...html.matchAll(/<span style="([^"]*)">([^<]*)<\/span>/g)];
    const cut = (words: string) => cells.find((cell) => cell[2] === words)?.[1] ?? "";

    for (const words of [long, `${long} Ave`]) {
      expect(cut(words)).toContain("text-overflow:ellipsis");
      expect(cut(words)).toContain("white-space:nowrap");
      expect(cut(words)).toContain("overflow:hidden");
    }
  });

  it("Given a Status choice or a tech is picked, when the chip row shows, then the Status or Technician chip shows as on", () => {
    const chipStyle = (html: string, name: string) =>
      html.match(new RegExp(`<button type="button" style="([^"]*)">${name}</button>`))?.[1] ?? "";
    const plainRow = page();
    const statusOn = page({ filters: withStatus(NO_FILTERS, "open") });
    const techOn = page({ filters: withTech(NO_FILTERS, NAOMI) });

    expect(chipStyle(plainRow, "Status")).not.toContain("var(--color-accent-soft)");
    expect(chipStyle(plainRow, "Technician")).not.toContain("var(--color-accent-soft)");
    expect(chipStyle(statusOn, "Status")).toContain("var(--color-accent-soft)");
    expect(chipStyle(techOn, "Technician")).toContain("var(--color-accent-soft)");
  });
});

describe("jobs page states", () => {
  it('Given the list is loading with nothing held, when the page shows, then "Loading jobs list…" and skeleton rows show', () => {
    const html = page({ page: undefined, state: "loading" });

    expect(wordsOn(html)).toContain("Loading jobs list…");
    expect(html.match(/data-skeleton/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
  });

  it("Given a list was held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above the held list", () => {
    const offline = jobsState(view({ hasData: true, errorCode: null, online: false }));
    const down = jobsState(view({ hasData: true, errorCode: "service_unavailable" }));

    const words = wordsOn(page({ state: offline }));

    expect(offline).toBe("offline");
    expect(down).toBe("offline");
    expect(words.indexOf("You're offline")).toBeGreaterThan(-1);
    expect(words.indexOf("Drain cleaning")).toBeGreaterThan(words.indexOf("You're offline"));
  });

  it('Given a list was held, when a reload fails with another code while online, then a "Couldn\'t refresh" banner shows above the held list', () => {
    const state = jobsState(view({ hasData: true, errorCode: "internal" }));

    const words = wordsOn(page({ state }));

    expect(state).toBe("stale");
    expect(words.indexOf("Couldn't refresh")).toBeGreaterThan(-1);
    expect(words.indexOf("Drain cleaning")).toBeGreaterThan(words.indexOf("Couldn't refresh"));
  });
});

describe("jobs page permissions", () => {
  it("Given the search answers 403 or 404, when the page shows, then the held list no longer shows and the error state shows", () => {
    const denied = jobsState(view({ hasData: true, errorCode: "permission_denied" }));
    const gone = jobsState(view({ hasData: true, errorCode: "not_found" }));

    const words = wordsOn(page({ state: denied }));

    expect(denied).toBe("error");
    expect(gone).toBe("error");
    expect(words).toContain("Jobs couldn't load");
    expect(words).not.toContain("Drain cleaning");
  });
});

// Spec: agent-os/specs/2026-12-15-1710-job-number-screens (Web: jobs table and drawer).
describe("jobs page job number", () => {
  it(`Given a jobs page with job 1043, when the table shows, then the first column "Job" shows "${jobNumber(1043)}"`, () => {
    const html = page({ page: answer([job({ number: 1043 })]) });

    const headers = headerCells(html);
    const [first] = firstCells(html);

    expect(headers[0]).toBe("Job");
    expect(first).toBe(jobNumber(1043));
  });

  it(`Given job 1043 of type "Water heater repair", when its drawer opens, then the title is "Water heater repair · ${jobNumber(1043)}"`, () => {
    const heater = job({ number: 1043, jobType: { name: "Water heater repair", icon: "wrench" } });

    const html = page({ page: answer([heater]), selectedId: heater.id });

    expect(drawerTitle(html)).toBe(`Water heater repair · ${jobNumber(1043)}`);
  });
});
