// What the API says of a made-up file of past jobs (B856): four rows, two of them jobs. Never shipped.
import type {
  ImportCheck,
  ImportColumn,
  ImportLeftOut,
  ImportPicture,
  JobImport,
} from "@jovi/shared";

export const BUSINESS_TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";

export const column = (
  index: number,
  header: string,
  kind: ImportColumn["kind"],
  finding: Partial<ImportColumn["finding"]> = {},
): ImportColumn => ({
  index,
  header,
  kind,
  samples: [`${header} 1`, `${header} 2`],
  finding: { level: "ok", code: "all_filled", count: null, kind: null, ...finding },
});

export const leftOut = (parts: Partial<ImportLeftOut> = {}): ImportLeftOut => ({
  sheet: "Jobs",
  row: 4,
  reason: "bad_amount",
  text: "ask Dani",
  sameAsRow: null,
  needsFix: true,
  customer: "Rosa Diaz",
  about: "Rekey, 12 Oak St",
  cells: ["3/14/2025", "Rosa Diaz", "ask Dani"],
  ...parts,
});

export const checkOfFile = (parts: Partial<ImportCheck> = {}): ImportCheck => ({
  jobs: 2,
  chargedCents: 40_000,
  keptCents: 13_000,
  keptUnknownJobs: 1,
  firstDay: "2024-11-03",
  lastDay: "2025-03-14",
  customers: 2,
  knownCustomers: 1,
  jobsWithoutPhone: 0,
  maybeTwice: [],
  newJobTypes: [],
  months: [
    { month: "2024-11", jobs: 1, chargedCents: 16_000 },
    { month: "2025-03", jobs: 1, chargedCents: 24_000 },
  ],
  firstJobs: [
    {
      day: "2024-11-03",
      customer: "Omar Haddad",
      jobType: "Rekey",
      address: null,
      tech: null,
      amountCents: 16_000,
    },
  ],
  ...parts,
});

export const picture = (parts: Partial<ImportPicture> = {}): ImportPicture => ({
  fileName: "old jobs.xlsx",
  rows: 4,
  sheets: [{ name: "Jobs", rows: 4, hidden: false, sameColumns: true, picked: true }],
  columns: [
    column(0, "Date", "date", { code: "dates" }),
    column(1, "Client", "customer"),
    column(2, "Price", "amount", { code: "prices" }),
  ],
  dateOrder: null,
  dateQuestion: null,
  rowsWithDateAbove: 0,
  problem: null,
  techs: [],
  jobTypes: [{ name: "", jobs: 2, jobTypeId: null, newName: "Past job" }],
  team: [],
  businessJobTypes: [{ id: BUSINESS_TYPE, name: "Rekey" }],
  check: checkOfFile(),
  leftOut: [
    leftOut(),
    leftOut({
      row: 6,
      reason: "total",
      text: null,
      needsFix: false,
      customer: null,
      about: null,
      cells: ["", "Total", "400"],
    }),
  ],
  ...parts,
});

export const savedImport = (parts: Partial<JobImport> = {}): JobImport => ({
  id: "0193b6a0-7c00-7000-8000-0000000000f1",
  fileName: "old jobs.xlsx",
  jobs: 2,
  chargedCents: 40_000,
  newCustomers: 1,
  leftOutRows: 2,
  firstDay: "2024-11-03",
  lastDay: "2025-03-14",
  createdAt: "2026-12-22T19:00:00.000Z",
  createdByName: "Avi Cohen",
  ...parts,
});
