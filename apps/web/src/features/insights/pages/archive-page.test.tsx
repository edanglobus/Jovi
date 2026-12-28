// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-15-1520-monthly-archive-web (Rows, Open a month, Permissions).
// ArchivePanel is the History page without hooks, rendered to markup. Assumed props:
// `state` (InsightsState), `chips` (from `yearChips`), `rows` (from `archiveRows`), `onYear(year)`
// and `onRetry()`. Assumed markup: the title is the page's <h1>; each month row has the table's
// open button, named with its month; the settlement is a Badge.
// B210 (agent-os/specs/2026-12-15-1630-archive-avg-ticket): an Average job column between
// Settlement and vs month before; the table's header cells are <th>.
// B211 (agent-os/specs/2026-12-15-1700-archive-export): props `showExport`, `exporting`,
// `canExport`, `banner` (`ExportBanner` or null), `onExport()` and `onRetryExport()`; the header's
// action is the B106 Export to Excel button when `showExport`.
import type { HistoryMonth } from "@jovi/shared";
import { act, type ComponentProps, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { ArchivePanel } from "..";
import { archiveRows, yearChips } from "../archive";
import type { ExportBanner } from "../insights";

type PanelProps = ComponentProps<typeof ArchivePanel>;

const month = (id: string, parts: Partial<HistoryMonth> = {}): HistoryMonth => ({
  month: id,
  revenueCents: 1500000,
  jobsDone: 120,
  averageCents: 12500,
  businessProfitCents: 800000,
  earningsCents: null,
  settlement: "closed",
  ...parts,
});

const MONTHS = [
  month("2026-12", { revenueCents: 600000, settlement: "open" }),
  month("2026-11", {
    revenueCents: 1842000,
    businessProfitCents: 987000,
    jobsDone: 142,
    averageCents: 12972,
  }),
  month("2026-10", { revenueCents: 1640000 }),
];

// B211's export props, until ArchivePanel takes them.
type ExportProps = {
  showExport: boolean;
  exporting: boolean;
  canExport: boolean;
  banner: ExportBanner | null;
  onExport: () => void;
  onRetryExport: () => void;
};

const props = (overrides: Partial<PanelProps & ExportProps> = {}): PanelProps =>
  ({
    state: "ready",
    chips: yearChips([2026], 2026),
    rows: archiveRows(MONTHS, 2026),
    onYear: () => undefined,
    onRetry: () => undefined,
    showExport: false,
    exporting: false,
    canExport: true,
    banner: null,
    onExport: () => undefined,
    onRetryExport: () => undefined,
    ...overrides,
  }) as PanelProps;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The panel's markup. In a DOM: the v4 table asks how wide the window is. */
function htmlOf(node: ReactElement) {
  const host = document.createElement("div");
  const root = createRoot(host);
  act(() => root.render(node));
  const html = host.innerHTML;
  act(() => root.unmount());
  return html;
}

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&amp;", "&")
    .replaceAll("&#x27;", "'")
    .replace(/\s+/g, " ")
    .trim();

/** The names of a row's open button. */
const openNames = (rowHtml: string) =>
  [...rowHtml.matchAll(/<button\b[^>]*aria-label="([^"]*)"/g)].map(([, name = ""]) => name);

/** Each table row's markup, header row left out. */
const tableRows = (html: string) =>
  [...html.matchAll(/<tr\b[^>]*>(.*?)<\/tr>/gs)]
    .map(([, inner = ""]) => inner)
    .filter((inner) => inner.includes("<td"));

/** The badges of a row: a colored dot (its classes) and the words after it. */
const badges = (rowHtml: string) =>
  [
    ...rowHtml.matchAll(
      /<span\b[^>]*><span aria-hidden="true" class="([^"]*\brounded-full\b[^"]*)"><\/span>([^<]+)<\/span>/g,
    ),
  ].map(([, dot = "", inner = ""]) => ({ words: plain(inner), dot }));

/** The words of each header cell, in order. */
const headers = (html: string) =>
  [...html.matchAll(/<th\b[^>]*scope="col"[^>]*>(.*?)<\/th>/gs)].map(([, inner = ""]) =>
    plain(inner),
  );

/** The element holding exactly these words keeps them on one line cut with "…" (`truncate`). */
const cutOnOneLine = (html: string, words: string) =>
  [...html.matchAll(/<(\w+)\b([^>]*)>([^<]*)<\/\1>/g)].some(
    ([, , attributes = "", inner = ""]) =>
      plain(inner) === words && /\btruncate\b/.test(attributes),
  );

describe("archive page avg. ticket", () => {
  it("Given the table, when it shows, then the columns read Month, Charged, You kept, Jobs, Average job, vs month before in that order", () => {
    const page = htmlOf(<ArchivePanel {...props()} />);

    const found = headers(page);

    expect(found).toEqual([
      "Month",
      "Charged",
      "You kept",
      "Jobs",
      "Average job",
      "vs month before",
    ]);
  });

  it('Given November 2026 with `averageCents` 12972, when its row shows, then Average job reads "$130"', () => {
    const page = htmlOf(<ArchivePanel {...props()} />);

    const november = plain(tableRows(page)[1] ?? "");

    expect(november).toContain("142 $130");
  });

  it('Given a month with `averageCents` null, when its row shows, then Average job reads "—"', () => {
    const months = [month("2026-12", { jobsDone: 0, averageCents: null }), month("2026-11")];
    const rows = archiveRows(months, 2026);

    const page = htmlOf(<ArchivePanel {...props({ rows })} />);

    expect(plain(tableRows(page)[0] ?? "")).toContain("0 — Same");
  });

  it('Given a very large average, when its row shows, then the value stays on one line cut with "…"', () => {
    const rows = archiveRows([month("2026-12", { averageCents: 12_345_678_901_234 })], 2026);

    const page = htmlOf(<ArchivePanel {...props({ rows })} />);

    expect(plain(tableRows(page)[0] ?? "")).toContain("$123,456,789,012");
    expect(cutOnOneLine(page, "$123,456,789,012")).toBe(true);
  });
});

describe("archive page", () => {
  it('Given the header, when it shows, then it reads "History" and "Every month since you started"', () => {
    const page = htmlOf(<ArchivePanel {...props()} />);

    const title = /<h1\b[^>]*>(.*?)<\/h1>/s.exec(page)?.[1] ?? "";

    expect(plain(title)).toBe("History");
    expect(plain(page)).toContain("Every month since you started");
  });

  it("Given a month with `settlement` open, when its row shows, then it says Not settled up; given closed, nothing, as most are", () => {
    const page = htmlOf(<ArchivePanel {...props()} />);

    const [december, november] = tableRows(page);

    expect(badges(december ?? "").map((one) => one.words)).toEqual(["Not settled up"]);
    expect(badges(december ?? "")[0]?.dot).not.toContain("bg-status-success");
    expect(badges(november ?? "")).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-27-2350-dashboard-and-insights
  it("Given every month imported, then it is said once under the table; given only some, on their rows", () => {
    const months = (both: number) => [
      month("2026-12", { importedJobs: 3 }),
      month("2026-11", { importedJobs: both }),
    ];
    const all = plain(htmlOf(<ArchivePanel {...props({ rows: archiveRows(months(3), 2026) })} />));
    const some = plain(htmlOf(<ArchivePanel {...props({ rows: archiveRows(months(0), 2026) })} />));

    expect(all).toContain("All these months have jobs from your file.");
    expect(all.match(/Imported/g)).toBeNull();
    expect(some.match(/Imported/g)).toHaveLength(1);
    expect(some).not.toContain("All these months");
  });

  it("Given the row of November 2026, when it is clicked, then `/insights?month=2026-11` opens", () => {
    const page = htmlOf(<ArchivePanel {...props()} />);

    // The click itself and the URL: archive-page.dom.test.tsx, on a router.
    const [name] = openNames(tableRows(page)[1] ?? "");

    expect(name).toContain("November 2026");
  });
});

describe("archive page export to excel", () => {
  it('Given `export.run` and `job.view_all` in the business, when the History page shows, then the header shows "Export to Excel"', () => {
    const page = htmlOf(<ArchivePanel {...props({ showExport: true })} />);

    const buttons = [...page.matchAll(/<button\b[^>]*>(.*?)<\/button>/gs)].map(([, inner = ""]) =>
      plain(inner),
    );

    expect(buttons).toContain("Export to Excel");
    expect(plain(page)).toContain("November 2026");
  });

  it("Given a person without `export.run` or without `job.view_all` in the business, when the History page shows, then there is no Export to Excel button", () => {
    const page = htmlOf(<ArchivePanel {...props({ showExport: false })} />);

    const words = plain(page);

    expect(words).toContain("November 2026");
    expect(words).not.toContain("Export to Excel");
  });

  it("Given someone who may import, then the header has the way to Import, also with no export; nobody else sees it (B856)", () => {
    const page = (importHref: string | null) => htmlOf(<ArchivePanel {...props({ importHref })} />);

    expect(page("/jobs/import?business=a")).toMatch(/<a\b[^>]*href="\/jobs\/import\?business=a"/);
    expect(plain(page(null))).not.toContain("Import");
  });
});

// B215 (agent-os/specs/2026-12-15-1710-history-empty-state), design 07 Empty. Assumed: a prop
// `empty` (boolean, from `useArchive`, `archiveEmpty` of the answer) and `state` "empty" when
// the answer held has no month with a job; then the page shows the shared EmptyState (icon
// `chart`, its title an <h2>) and no year chips (`Segmented`, role="radio") and no <table>, even
// when `chips` and `rows` are given.
// B340: the `chart` icon is Lucide's chart-column (class `lucide-chart-column`).
const CHART = "lucide-chart-column";
const ZERO = { revenueCents: 0, businessProfitCents: 0, jobsDone: 0, averageCents: null };
const EMPTY_MONTHS = [month("2026-12", ZERO), month("2026-11", ZERO)];

const emptyProps = (overrides: Partial<PanelProps & ExportProps> = {}) =>
  props({
    state: "empty",
    empty: true,
    chips: yearChips([2026], 2026),
    rows: archiveRows(EMPTY_MONTHS, 2026),
    ...overrides,
  } as Partial<PanelProps & ExportProps>);

const buttonWords = (html: string) =>
  [...html.matchAll(/<button\b[^>]*>(.*?)<\/button>/gs)].map(([, inner = ""]) => plain(inner));

/** The empty state's title (an <h2>), body and whether its icon is the chart. */
const emptyState = (html: string) => {
  const section = /<section\b[^>]*>(.*?)<\/section>/s.exec(html)?.[1] ?? "";
  return {
    title: plain(/<h2\b[^>]*>(.*?)<\/h2>/s.exec(section)?.[1] ?? ""),
    body: plain(/<p\b[^>]*>(.*?)<\/p>/s.exec(section)?.[1] ?? ""),
    chart: section.includes(CHART),
  };
};

describe("archive page empty state", () => {
  it('Given an empty answer, when the page shows, then "Nothing collected in this period" and "A month shows here once a job in it is closed." show with the chart icon', () => {
    const page = htmlOf(<ArchivePanel {...emptyProps()} />);

    const found = emptyState(page);

    expect(found).toEqual({
      title: "Nothing collected in this period",
      body: "A month shows here once a job in it is closed.",
      chart: true,
    });
  });

  it('Given an empty answer, when the page shows, then no year chip (not even "All time") and no table show', () => {
    const page = htmlOf(<ArchivePanel {...emptyProps()} />);

    const words = plain(page);

    expect(words).toContain("Nothing collected in this period");
    expect(page).not.toContain('role="radio"');
    expect(words).not.toContain("All time");
    expect(words).not.toContain("2026");
    expect(page).not.toContain("<table");
  });

  it('Given an empty answer, when the page shows, then the header reads "History" and its subtitle, and Export to Excel shows by the same actions as before (B211)', () => {
    const withExport = htmlOf(<ArchivePanel {...emptyProps({ showExport: true })} />);
    const without = htmlOf(<ArchivePanel {...emptyProps({ showExport: false })} />);

    const title = /<h1\b[^>]*>(.*?)<\/h1>/s.exec(withExport)?.[1] ?? "";

    expect(plain(title)).toBe("History");
    expect(plain(withExport)).toContain("Every month since you started");
    expect(emptyState(withExport).title).toBe("Nothing collected in this period");
    expect(buttonWords(withExport)).toContain("Export to Excel");
    expect(buttonWords(without)).not.toContain("Export to Excel");
  });

  it('Given an empty answer, when the page shows, then no "Change date range" button shows', () => {
    const page = htmlOf(<ArchivePanel {...emptyProps()} />);

    const words = plain(page);

    expect(words).toContain("Nothing collected in this period");
    expect(words).not.toContain("Change date range");
    expect(words).not.toContain("Choose a different");
  });
});

describe("archive page empty state permissions", () => {
  it('Given a person with no business giving `analytics.view_all`, when the page shows, then "No access to insights" shows, not the empty state', () => {
    const page = htmlOf(<ArchivePanel {...emptyProps({ state: "no_access" })} />);

    const words = plain(page);

    expect(words).toContain("No access to insights");
    expect(words).not.toContain("Nothing collected in this period");
    expect(page).not.toContain(`d="${CHART}"`);
  });
});
