// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283, Web job rows): Dani was erased
// in Key Pro; her jobs keep her tech id and the API answers her name as null.
import type { CorrectionPreview, JobListItem, JobSearchPage } from "@jovi/shared";
import type { ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { wordsOn } from "../../../test/react-tree";
import { JobsPanel } from ".";
import { moneyCard } from "./correction";
import type { JobDetailView } from "./hooks/use-job-detail";
import { type JobsPageState, NO_FILTERS } from "./jobs";

type PanelProps = ComponentProps<typeof JobsPanel>;

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const CHICAGO = "America/Chicago";

const danisJob = (parts: Partial<JobListItem> = {}): JobListItem => ({
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  businessId: BUSINESS,
  number: 1043,
  status: "done",
  urgent: false,
  jobType: { name: "Water heater repair", icon: "wrench" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  customerName: "John Reed",
  address: "1 Main St",
  techId: DANI,
  techName: null,
  start: "2026-12-12T16:00:00.000Z",
  closedAt: "2026-12-12T18:30:00.000Z",
  amountCents: 42000,
  paymentMethod: "cash",
  ...parts,
});

const answer = (items: JobListItem[]): JobSearchPage => ({
  items,
  nextCursor: null,
  totals: [{ businessId: BUSINESS, jobs: items.length, amountCents: 0 }],
});

const noop = () => undefined;
const page = (job: JobListItem) =>
  renderToString(
    <JobsPanel
      {...({
        page: answer([job]),
        state: "ready" as JobsPageState,
        timeZone: CHICAGO,
        techs: [],
        filters: NO_FILTERS,
        search: "",
        pageNumber: 1,
        selectedId: job.id,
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
      } as PanelProps)}
    />,
  );

/** Readable words of the first table body row. */
const firstRow = (html: string) =>
  wordsOn(html.match(/<tbody\b[^>]*>.*?(<tr\b[^>]*>.*?<\/tr>)/s)?.[1] ?? "");

/** The words right after the drawer's "Technician" label. */
const drawerTech = (html: string) => {
  const words = wordsOn(html.slice(html.indexOf('role="dialog"')));
  return words[words.indexOf("Technician") + 1];
};

const preview: CorrectionPreview = {
  techPercent: 35,
  partsCents: 6000,
  paidTo: "tech",
  now: {
    amountCents: 42000,
    techShareCents: 12600,
    businessShareCents: 29400,
    businessKeepsCents: 23400,
  },
  after: null,
};

describe("Removed person on web job rows", () => {
  it('Given Dani\'s job with a null name, when Olivia reads the jobs table and the job drawer, then Tech shows "Removed person"', () => {
    const job = danisJob();

    const html = page(job);

    expect(firstRow(html)).toContain("Removed person");
    expect(firstRow(html)).not.toContain("No technician assigned");
    expect(drawerTech(html)).toBe("Removed person");
  });

  it('Given a job with no tech id, when Olivia reads the jobs table and the job drawer, then Tech still shows "No technician assigned"', () => {
    const job = danisJob({ status: "new", techId: null, techName: null, closedAt: null });

    const html = page(job);

    expect(firstRow(html)).toContain("No technician assigned");
    expect(drawerTech(html)).toBe("No technician assigned");
  });

  it('Given Dani\'s done job, when Olivia opens its Money card, then it reads "Removed person gets" and "Closed {time} by Removed person · {method}"', () => {
    const job = danisJob();

    const card = moneyCard(job, preview, CHICAGO);

    expect(card.closed).toBe("Closed Dec 12, 12:30 PM by Removed person · Cash");
    expect(card.lines.find((line) => line.kind === "techGets")).toEqual({
      kind: "techGets",
      label: "Removed person gets",
      value: "$126.00",
    });
  });
});
