// Spec: agent-os/specs/2026-12-27-0930-import-past-jobs (B856), "Phone": Past job for a job of an import.
import type { JobDetail, JobImported } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeRoutes, good, leave, open, start } from "../../../test/screen.fake";
import { importedJobView } from "./imported-job";
import { PastJobScreen } from "./screens/PastJobScreen";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../invoices", () => ({ InvoiceCard: "InvoiceCard" }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const NOW = "2026-12-22T20:10:00.000Z";
const from: JobImported = {
  fileName: "old jobs.xlsx",
  sheet: "",
  row: 4,
  importedAt: NOW,
  day: "2025-03-14",
  customerName: "Rosa Diaz",
  address: null,
  notes: null,
  amountCents: 24_000,
  partsCents: null,
  techPayCents: null,
  keptCents: null,
};
const job = {
  id: JOB,
  number: 1042,
  businessId: A,
  status: "done",
  jobType: { name: "Lock change" },
  customer: null,
  techName: "Mike Old",
  quotedPriceCents: null,
  timeline: [],
  imported: from,
} as unknown as JobDetail;
const viewOf = (parts: Partial<JobImported> = {}) =>
  importedJobView(job, { ...from, ...parts }, "America/Chicago", new Date(NOW));

beforeEach(() => start(NOW));
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("what it says", () => {
  it("Given a file with holes, then what it didn't say is Not known, never $0, and an empty field has no row", () => {
    const view = viewOf();

    expect(view.day).toBe("Fri, Mar 14, 2025");
    expect(view.details.map((row) => row.value)).toEqual(["Rosa Diaz", "Mike Old"]);
    expect(view.money.map((row) => row.value)).toEqual([
      "$240.00",
      "Not known",
      "Not known",
      "Not known",
    ]);
    expect(viewOf({ partsCents: 0 }).money[1]?.value).toBe("$0.00");
  });

  it("Given a sheet's name, then where it came from has it", () => {
    expect(viewOf().cameFrom).toContain("Row 4 of old jobs.xlsx");
    expect(viewOf({ sheet: "2025" }).cameFrom).toContain("Row 4 of 2025 in old jobs.xlsx");
  });
});

it("Given an imported job, when Past job opens, then it shows the file's money and nothing that changes it", async () => {
  fakeRoutes({
    getJobDetail: () => good({ job }),
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    getJobClosePhoto: () => good({ photo: null }),
    getJobMoney: () => good({ money: null }),
  });

  const page = await open(() => jsx(PastJobScreen, { businessId: A, jobId: JOB }));

  const words = page.words().join("\n");
  expect(words).toContain("Not known");
  expect(words).toContain("Row 4 of old jobs.xlsx");
  expect(words).not.toMatch(/fix the amount|send receipt|timeline/i);
  expect(page.parts("InvoiceCard")).toEqual([]);
});
