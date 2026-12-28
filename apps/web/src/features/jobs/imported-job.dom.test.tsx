// Spec: agent-os/specs/2026-12-27-0930-import-past-jobs (B856): a job of an import on the Jobs page.
// The whole page in happy-dom; the API and the signed in person are fakes (test/jobs-page.fake.tsx).
import type { JobImported } from "@jovi/shared";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  detailOf,
  dialog,
  doneJob,
  footerButtons,
  OWNER,
  ok,
  open,
  openButton,
  openFresh,
  page,
  press,
  rowOf,
  sections,
  sentTo,
  setUp,
  shown,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const imported = (parts: Partial<JobImported> = {}): JobImported => ({
  fileName: "old jobs.xlsx",
  sheet: "Jobs",
  row: 4,
  importedAt: "2026-12-22T19:00:00.000Z",
  day: "2025-03-14",
  customerName: "Rosa Diaz",
  address: null,
  notes: null,
  amountCents: 24_000,
  partsCents: 0,
  techPayCents: null,
  keptCents: null,
  ...parts,
});

beforeEach(async () => {
  setUp();
  // All that an owner may do to a normal done job.
  auth.businesses = {
    [A]: [...OWNER, "job.create", "job.cancel", "job.change_amount_after_close", "import.run"],
  };
  await open(<p />);
});
afterEach(tearDown);

async function openImported(from: JobImported) {
  const row = doneJob({
    customerName: "Rosa Diaz",
    techId: null,
    techName: null,
    start: "2025-03-14T17:00:00.000Z",
    imported: true,
    paymentMethod: null,
  });
  api.table = () => page([row]);
  api.answers.getJobDetail = () =>
    ok({ job: { ...detailOf(row), customer: null, techName: "Mike Old", imported: from } });
  await openFresh(<JobsPage />);
  await press(openButton(rowOf("Rosa Diaz")));
}

it("Given an imported job with holes, when it opens, then it says what the file didn't, and where it came from", async () => {
  await openImported(imported());

  const panel = words(dialog());
  expect(sections()).toEqual(["Details", "Money", "Where it came from"]);
  expect(panel).toContain("Tech's pay Not known");
  expect(panel).toContain("You kept Not known");
  expect(panel).toContain("Tech Mike Old");
  expect(panel).toContain("Row 4 of Jobs in old jobs.xlsx, imported Dec 22.");
  // A file has no time of day.
  expect(panel).not.toMatch(/\d(:\d\d)? [AP]M/);
});

it("Given an imported job, then nothing on it can be changed, and no money is asked for it", async () => {
  await openImported(imported({ techPayCents: 7_000, keptCents: 17_000 }));

  expect(footerButtons()).toEqual([]);
  expect(words(dialog())).not.toMatch(/correct the amount|invoice|receipt|cancel job|edit/i);
  expect(sentTo("previewJobCorrection")).toEqual([]);
  expect(words(dialog())).toContain("You kept $170.00");
});

it("Given someone with import.run, then Jobs has Import, and nobody else sees it", async () => {
  const link = () => document.querySelector('a[href^="/jobs/import"]');
  await openFresh(<JobsPage />);
  expect(words(link())).toBe("Import");
  // In a phone's window too, in the title's row.
  expect(link()?.closest("header")?.innerHTML).not.toContain("basis-full");

  auth.businesses = { [A]: OWNER };
  await openFresh(<JobsPage />);

  expect(shown()).toContain("Jobs");
  expect(link()).toBeNull();
});
