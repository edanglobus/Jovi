// Spec: agent-os/specs/2026-12-15-1520-monthly-archive-web (Rows, Open a month, Permissions).
// ArchivePanel is the History page without hooks, rendered with renderToString. Assumed props:
// `state` (InsightsState), `chips` (from `yearChips`), `rows` (from `archiveRows`), `onYear(year)`
// and `onRetry()`. Assumed markup: the title is the page's <h1>; each month row's Month cell is a
// link (`<a href>`, AppLink) to This month at that month; the settlement is the shared Pill.
// B210 (agent-os/specs/2026-12-15-1630-archive-avg-ticket): an Avg. ticket column between
// Settlement and vs prev.; the table's header cells are <th>.
// B211 (agent-os/specs/2026-12-15-1700-archive-export): props `showExport`, `exporting`,
// `canExport`, `banner` (`ExportBanner` or null), `onExport()` and `onRetryExport()`; the header's
// action is the B106 Export to Excel button when `showExport`.
import type { HistoryMonth } from "@jovi/shared";
import type { ComponentProps } from "react";
import { renderToString } from "react-dom/server";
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

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&amp;", "&")
    .replaceAll("&#x27;", "'")
    .replace(/\s+/g, " ")
    .trim();

/** Each link's words and href, from the markup. */
const links = (html: string) =>
  [...html.matchAll(/<a\b([^>]*)>(.*?)<\/a>/gs)].map(([, attributes = "", inner = ""]) => ({
    words: plain(inner),
    href: (/\bhref="([^"]*)"/.exec(attributes)?.[1] ?? "").replaceAll("&amp;", "&"),
  }));

/** Each table row's markup, header row left out. */
const tableRows = (html: string) =>
  [...html.matchAll(/<tr\b[^>]*>(.*?)<\/tr>/gs)]
    .map(([, inner = ""]) => inner)
    .filter((inner) => inner.includes("<td"));

/** The pills of a row: the inline-block spans with a full radius, their words and style. */
const pills = (rowHtml: string) =>
  [
    ...rowHtml.matchAll(
      /<span\b[^>]*style="([^"]*border-radius:var\(--radius-full\)[^"]*)"[^>]*>(.*?)<\/span>/gs,
    ),
  ].map(([, style = "", inner = ""]) => ({ words: plain(inner), style }));

/** The words of each header cell, in order. */
const headers = (html: string) =>
  [...html.matchAll(/<th\b[^>]*>(.*?)<\/th>/gs)].map(([, inner = ""]) => plain(inner));

/** The element holding exactly these words keeps them on one line cut with "…". */
const cutOnOneLine = (html: string, words: string) =>
  [...html.matchAll(/<(\w+)\b([^>]*)>([^<]*)<\/\1>/g)].some(
    ([, , attributes = "", inner = ""]) =>
      plain(inner) === words &&
      /white-space:nowrap/.test(attributes) &&
      /overflow:hidden/.test(attributes) &&
      /text-overflow:ellipsis/.test(attributes),
  );

describe("archive page avg. ticket", () => {
  it("Given the table, when it shows, then the columns read Month, Revenue, Profit, Jobs, Settlement, Avg. ticket, vs prev. in that order", () => {
    const page = renderToString(<ArchivePanel {...props()} />);

    const found = headers(page);

    expect(found).toEqual([
      "Month",
      "Revenue",
      "Profit",
      "Jobs",
      "Settlement",
      "Avg. ticket",
      "vs prev.",
    ]);
  });

  it('Given November 2026 with `averageCents` 12972, when its row shows, then Avg. ticket reads "$130"', () => {
    const page = renderToString(<ArchivePanel {...props()} />);

    const november = plain(tableRows(page)[1] ?? "");

    expect(november).toContain("Closed $130");
  });

  it('Given a month with `averageCents` null, when its row shows, then Avg. ticket reads "—"', () => {
    const months = [month("2026-12", { jobsDone: 0, averageCents: null }), month("2026-11")];
    const rows = archiveRows(months, 2026);

    const page = renderToString(<ArchivePanel {...props({ rows })} />);

    expect(plain(tableRows(page)[0] ?? "")).toContain("Closed — Same");
  });

  it('Given a very large average, when its row shows, then the value stays on one line cut with "…"', () => {
    const rows = archiveRows([month("2026-12", { averageCents: 12_345_678_901_234 })], 2026);

    const page = renderToString(<ArchivePanel {...props({ rows })} />);

    expect(plain(tableRows(page)[0] ?? "")).toContain("$123,456,789,012");
    expect(cutOnOneLine(page, "$123,456,789,012")).toBe(true);
  });
});

describe("archive page", () => {
  it('Given the header, when it shows, then it reads "History" and "Every month since you started. Open a month to see its numbers and closed jobs."', () => {
    const page = renderToString(<ArchivePanel {...props()} />);

    const title = /<h1\b[^>]*>(.*?)<\/h1>/s.exec(page)?.[1] ?? "";

    expect(plain(title)).toBe("History");
    expect(plain(page)).toContain(
      "Every month since you started. Open a month to see its numbers and closed jobs.",
    );
  });

  it("Given a month with `settlement` open, when its row shows, then it shows the Open pill; given closed, the Closed pill", () => {
    const page = renderToString(<ArchivePanel {...props()} />);

    const [december, november] = tableRows(page);

    expect(pills(december ?? "").map((one) => one.words)).toEqual(["Open"]);
    expect(pills(december ?? "")[0]?.style).toContain("var(--color-accent-soft)");
    expect(pills(november ?? "").map((one) => one.words)).toEqual(["Closed"]);
    expect(pills(november ?? "")[0]?.style).toContain("var(--color-success-soft)");
  });

  it("Given the row of November 2026, when it is clicked, then `/insights?month=2026-11` opens", () => {
    const page = renderToString(<ArchivePanel {...props()} />);

    const found = links(page);

    expect(found).toContainEqual({ words: "November 2026", href: "/insights?month=2026-11" });
  });
});

describe("archive page export to excel", () => {
  it('Given `export.run` and `job.view_all` in the business, when the History page shows, then the header shows "Export to Excel"', () => {
    const page = renderToString(<ArchivePanel {...props({ showExport: true })} />);

    const buttons = [...page.matchAll(/<button\b[^>]*>(.*?)<\/button>/gs)].map(([, inner = ""]) =>
      plain(inner),
    );

    expect(buttons).toContain("Export to Excel");
    expect(plain(page)).toContain("November 2026");
  });

  it("Given a person without `export.run` or without `job.view_all` in the business, when the History page shows, then there is no Export to Excel button", () => {
    const page = renderToString(<ArchivePanel {...props({ showExport: false })} />);

    const words = plain(page);

    expect(words).toContain("November 2026");
    expect(words).not.toContain("Export to Excel");
  });
});
