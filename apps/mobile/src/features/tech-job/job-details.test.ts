// Spec: agent-os/specs/2026-12-23-0005-tech-job-details (B369, the job page's rows)
import { getJobWork, type Job, type JobWork } from "@jovi/shared";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jobDetailRows, jobWorkReadOptions } from "./job-details";
import { screenState } from "./screen-state";

const zone = { locale: "en-US", timeZone: "America/New_York" };

const emptyJob: Job = {
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "accepted",
  techId: "0193b6a0-7c00-7000-8000-0000000000a1",
  address: "1 Main St",
  scheduledAt: null,
  urgent: false,
  quotedPriceCents: null,
  leadSource: null,
  notes: null,
  customFields: {},
  createdAt: "2026-12-14T03:00:00.000Z",
  number: 1001,
  stuck: false,
  durationMinutes: 60,
};

const workWith = (
  job: Partial<Job> = {},
  customFieldList: JobWork["customFieldList"] = [],
): JobWork => ({
  job: { ...emptyJob, ...job },
  jobType: { name: "Car lockout", icon: "car" },
  customFieldList,
  customer: { name: "Dana", phone: "+15555550100", email: null },
});

const carFields: JobWork["customFieldList"] = [
  { key: "make", label: "Car make", value: "Honda" },
  { key: "year", label: "Car year", value: 2008 },
];
const fullWork = workWith(
  { scheduledAt: "2026-12-23T15:30:00.000Z", notes: "Gate code 4411", quotedPriceCents: 18550 },
  carFields,
);
const fullRows = [
  { label: "Note from the office", value: "Gate code 4411" },
  { label: "Car make", value: "Honda" },
  { label: "Car year", value: "2008" },
  { label: "Price told on the phone", value: "$185.50" },
];

/** What the page draws; a row's key is not on screen. */
const rowsOf = (work: JobWork, at = zone) =>
  jobDetailRows(work, at).map(({ label, value }) => ({ label, value }));
const valuesOf = (work: JobWork, at = zone) => rowsOf(work, at).map((row) => row.value);

describe("the rows", () => {
  // Spec: agent-os/specs/2026-12-24-0643-phone-estimates (B556)
  it("Given `jobDetailRows`, then it takes the job and the zone only", () => {
    expect(jobDetailRows).toHaveLength(2);
  });

  it("Given a job with a time, notes, custom fields and a quoted price, when its page shows, then there is one row each but the time, in that order, with its label and value", () => {
    const rows = rowsOf(fullWork);

    expect(rows).toEqual(fullRows);
  });

  it("Given a job with none of them, when its page shows, then there are no rows", () => {
    const rows = rowsOf(workWith());

    expect(rows).toEqual([]);
  });

  it("Given a job with only notes, when its page shows, then the note is the only row", () => {
    const rows = rowsOf(workWith({ notes: "Ring twice" }));

    expect(rows).toEqual([{ label: "Note from the office", value: "Ring twice" }]);
  });

  // Spec: agent-os/specs/2026-12-25-1900-owner-sees-added-by (B601)
  it.each([
    [true, "Your note"],
    [false, "Note from the office"],
  ])("Given `isOwnNote` is %s, then the phone says %s", (isOwnNote, label) => {
    const rows = rowsOf({ ...workWith({ notes: "Ring twice" }), isOwnNote });

    expect(rows).toEqual([{ label, value: "Ring twice" }]);
  });

  it('Given a saved copy with no `isOwnNote`, then it still opens and the phone says "Note from the office"; one that has it keeps "Your note"', () => {
    const opened = (kept: JobWork) =>
      rowsOf(getJobWork.response.schema.parse(JSON.parse(JSON.stringify(kept))))[0]?.label;

    expect(opened(fullWork)).toBe("Note from the office");
    expect(opened({ ...fullWork, isOwnNote: true })).toBe("Your note");
  });

  it('Given custom fields with text, a yes, a no and a number, when its page shows, then they read as saved, "Yes", "No" and plain digits (2008, never 2,008), in the API\'s order', () => {
    const rows = rowsOf(
      workWith({}, [
        { key: "make", label: "Car make", value: "Honda" },
        { key: "keys", label: "Has spare key", value: true },
        { key: "alarm", label: "Has alarm", value: false },
        { key: "year", label: "Car year", value: 2008 },
      ]),
    );

    expect(rows).toEqual([
      { label: "Car make", value: "Honda" },
      { label: "Has spare key", value: "Yes" },
      { label: "Has alarm", value: "No" },
      { label: "Car year", value: "2008" },
    ]);
  });

  it("Given notes of more than one line, when its page shows, then the value is the whole text as written", () => {
    const notes = "Gate code 4411.\n\nDog in the yard,\n  call first.";

    const values = valuesOf(workWith({ notes }));

    expect(values).toEqual([notes]);
  });

  it('Given a quoted price of 18550 cents, when its page shows, then it reads "$185.50"', () => {
    const values = valuesOf(workWith({ quotedPriceCents: 18550 }));

    expect(values).toEqual(["$185.50"]);
  });

  // Spec: agent-os/specs/2026-12-26-0900-tax-on-top, "Phone" (B720)
  it("Given a job with a tax rate, then the tech sees it is added on top of the price; without one there is no row", () => {
    const rows = [825, 0, null].map((taxBasisPoints) => rowsOf(workWith({ taxBasisPoints })));

    expect(rows).toEqual([[{ label: "Tax", value: "8.25%, added on top of the price" }], [], []]);
  });

  it('Given a quoted price of 0, when its page shows, then it reads "$0.00"', () => {
    const values = valuesOf(workWith({ quotedPriceCents: 0 }));

    expect(values).toEqual(["$0.00"]);
  });
});

/** Opens the page over a held answer, with the app's 30 second staleTime. */
function openPage(held: JobWork, answer: () => Promise<{ value: JobWork; saved: boolean }>) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry: false } },
  });
  const queryKey = ["jobWork", held.job.businessId, held.job.id, "ann"];
  client.setQueryData(queryKey, { value: held, saved: false });
  const queryFn = vi.fn(answer);
  const page = new QueryObserver(client, { ...jobWorkReadOptions, queryKey, queryFn });
  closers.push(page.subscribe(() => undefined));
  return { page, queryFn };
}
const closers: (() => void)[] = [];

describe("offline and fresh", () => {
  afterEach(() => {
    for (const close of closers.splice(0)) close();
  });

  it("Given a job kept offline, when its saved copy is read back, then the same rows show", () => {
    const kept = JSON.stringify(fullWork);

    // The saved copy is JSON, checked with the answer's own schema (my-schedule saved reads).
    const readBack = getJobWork.response.schema.parse(JSON.parse(kept));

    expect(rowsOf(readBack)).toEqual(fullRows);
  });

  it("Given a job just accepted (its held answer has no custom fields), when its page opens, then the job is read again and the custom fields show", async () => {
    const { page, queryFn } = openPage(workWith(), async () => ({
      value: workWith({}, carFields),
      saved: false,
    }));

    await vi.waitFor(() => expect(page.getCurrentResult().isFetching).toBe(false));

    const work = page.getCurrentResult().data?.value;
    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(work && valuesOf(work)).toEqual(["Honda", "2008"]);
  });

  it("Given that read finds no network, when the page is open, then the held job and its rows stay", async () => {
    const held = workWith({ notes: "Ring twice" });
    const { page } = openPage(held, async () => {
      throw new Error("service_unavailable");
    });

    await vi.waitFor(() => expect(page.getCurrentResult().isError).toBe(true));

    const { data, isPending } = page.getCurrentResult();
    const errorCode = "service_unavailable";
    expect(screenState({ isPending, hasData: data !== undefined, errorCode })).toBe("ready");
    expect(data && valuesOf(data.value)).toEqual(["Ring twice"]);
  });
});
