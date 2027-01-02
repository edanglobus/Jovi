// Jobs in the new look, in words (B910). Spec: agent-os/specs/2026-12-28-1400-servlex-look (Jobs on the web)
// Monday 2026-12-28, 12:10 PM in Chicago (UTC-6).
import type { JobListItem, JobsTableRow } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tablePage } from "../../../test/jobs-table.fake";
import { type JobFilters, NO_FILTERS } from "./jobs";
import { type ListLook, listGroups, pillOf, pillsOf, withPill } from "./list-look";

const NOW = new Date("2026-12-28T18:10:00Z");
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";
const ME = "0193b6a0-7c00-7000-8000-0000000000a2";
const LOOK: ListLook = {
  now: NOW,
  me: ME,
  canAssign: true,
  worksAlone: false,
  isUnpaidOnly: false,
};

let next = 0;
type Parts = Partial<JobListItem & JobsTableRow>;
const job = (
  customerName: string | null,
  start: string,
  parts: Parts = {},
): JobListItem & Parts => {
  next += 1;
  return {
    id: `0193b6a0-7c00-7000-8000-${String(next).padStart(12, "0")}`,
    businessId: "0193b6a0-7c00-7000-8000-00000000000a",
    number: 1000 + next,
    status: "accepted",
    urgent: false,
    jobType: { name: "Lockout", icon: "key" },
    customerId: "0193b6a0-7c00-7000-8000-0000000000c1",
    customerName,
    address: "18 Linden Ave, Springfield, NJ 07081",
    techId: MIKE,
    techName: "Mike Reyes",
    start,
    closedAt: null,
    amountCents: null,
    paymentMethod: null,
    unpaidInvoice: null,
    quotedPriceCents: 15_000,
    ...parts,
  };
};
const NONE = { status: "new", techId: null, techName: null, needsYou: "no_tech" } as const;
const DONE = { status: "done", amountCents: 24_000, paymentMethod: "card" } as const;

const groups = (items: Parameters<typeof tablePage>[0], look: Partial<ListLook> = {}) =>
  listGroups(tablePage(items), { ...LOOK, ...look });
const names = (all: ReturnType<typeof listGroups>) =>
  all.map(({ title, end, rows }) => [title, end, rows.map((row) => row.title)]);
const rowOf = (one: Parameters<typeof tablePage>[0][number], look: Partial<ListLook> = {}) => {
  const row = groups([one], look)[0]?.rows[0];
  if (!row) throw new Error("no row");
  return row;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the days of the list", () => {
  it("Given Jobs opens, then the jobs stand by day: today, the days ahead, then the days before, each with how many; in today the open ones come first by time, then the done ones", () => {
    const all = groups([
      job("Nina", "2026-12-28T20:15:00Z", NONE),
      job("Eva", "2026-12-29T20:00:00Z", NONE),
      job("Alice", "2026-12-28T14:00:00Z", DONE),
      job("Grace", "2026-12-28T19:00:00Z"),
      job("Lucy", "2026-12-28T17:30:00Z", { status: "arrived" }),
      job("Omar", "2026-12-29T14:30:00Z"),
      job("Riverside", "2026-12-30T20:00:00Z"),
      job("Tess", "2026-12-27T20:00:00Z", DONE),
    ]);

    expect(names(all)).toEqual([
      ["Today", "4 jobs", ["Lucy", "Grace", "Nina", "Alice"]],
      ["Tomorrow", "2 jobs", ["Omar", "Eva"]],
      ["Wed, Dec 30", "1 job", ["Riverside"]],
      ["Yesterday", "1 job", ["Tess"]],
    ]);
    expect(all.map(({ color }) => color)).toEqual(["accepted", "accepted", "accepted", "done"]);
  });

  it("Given a job of an earlier day that is late, has no tech, is not closed or not paid, then it stands first, under Needs you, with its date; one of today or later, and every one under Not paid, stands in its own day", () => {
    const all = groups([
      job("Owen", "2026-12-28T17:45:00Z", { needsYou: "late", lateSince: "2026-12-28T17:45:00Z" }),
      job("Old", "2026-12-26T17:45:00Z", { needsYou: "not_closed", status: "arrived" }),
      job("Never", "2026-12-25T17:45:00Z", NONE),
    ]);

    expect(names(all)).toEqual([
      ["Needs you", "2 jobs", ["Never", "Old"]],
      ["Today", "1 job", ["Owen"]],
    ]);
    expect(all[0]?.rows.map(({ time }) => time)).toEqual(["Dec 25", "Dec 26"]);
    expect(all[1]?.rows[0]?.time).toBe("11:45 AM");
    const owed = [job("Harbor", "2026-12-24T17:45:00Z", { ...DONE, needsYou: "unpaid" })];
    expect(groups(owed).map(({ title }) => title)).toEqual(["Needs you"]);
    expect(groups(owed, { isUnpaidOnly: true }).map(({ title }) => title)).toEqual(["Thu, Dec 24"]);
  });

  it("Given only a part of a day is read, then its count is the whole day's or left out, never the part's", () => {
    const today = "2026-12-28";
    const page = (needsYou: number) =>
      tablePage([job("Nina", "2026-12-28T20:15:00Z", NONE), job("Grace", "2026-12-28T19:00:00Z")], {
        nextCursor: "c2",
        groups: [
          { day: null, jobs: needsYou, totalCents: 0 },
          { day: today, jobs: 30, totalCents: 0 },
        ],
      });

    expect(names(listGroups(page(1), LOOK))[0]?.[1]).toBe("31 jobs");
    expect(names(listGroups(page(26), LOOK))[0]?.[1]).toBeUndefined();
    // Tomorrow's own jobs are not read yet: how many there are is not known.
    const ahead = tablePage([job("Eva", "2026-12-29T20:00:00Z", NONE)], { nextCursor: "c2" });
    expect(names(listGroups(ahead, LOOK))).toEqual([["Tomorrow", undefined, ["Eva"]]]);
  });
});

describe("a line of the list", () => {
  it("Given a job, then its line says the time, the customer, the work and the place, the tech, its step as a solid cell, the price and how it was paid; late says how late", () => {
    const step = (parts: Parts) => rowOf(job("Lucy", "2026-12-28T17:30:00Z", parts)).step;

    expect(rowOf(job("Lucy Hale", "2026-12-28T19:00:00Z", { urgent: true }))).toMatchObject({
      time: "1:00 PM",
      title: "Lucy Hale",
      line: "Urgent, Lockout, 18 Linden Ave, Springfield",
      tech: { name: "Mike Reyes", shownName: "Mike" },
      canGive: true,
      step: { color: "accepted", words: "Accepted" },
      price: "$150",
      paid: null,
    });
    expect(step({ needsYou: "late", lateSince: "2026-12-28T17:45:00Z" })).toEqual({
      color: "late",
      words: "25 min late",
    });
    expect(step(NONE)).toEqual({ color: "needsTech", words: "Needs a tech" });
    expect(step({ ...NONE, status: "offered" })).toEqual({ color: "waiting", words: "Waiting" });
    expect(step({ status: "on_the_way" })).toEqual({ color: "onTheWay", words: "On the way" });
    expect(step({ status: "arrived" })).toEqual({ color: "arrived", words: "Arrived" });
    expect(step({ status: "canceled" })).toEqual({ color: "waiting", words: "Canceled" });
  });

  it("Given a done job, then its line says what the customer paid with its tax and how, and nobody can be given it", () => {
    const done = job("Alice", "2026-12-28T14:00:00Z", { ...DONE, taxCents: 1_550, urgent: true });

    expect(rowOf(done)).toMatchObject({
      line: "Lockout, 18 Linden Ave, Springfield",
      canGive: false,
      step: { color: "done", words: "Done" },
      price: "$255.50",
      paid: { color: "done", words: "Paid, card" },
    });
    // Who may not see how it was paid gets the step alone.
    expect(rowOf({ ...done, paymentMethod: null }).paid).toBeNull();
  });

  it("Given Not paid, then each line has Mark paid; elsewhere it says Invoice sent", () => {
    const unpaidInvoice = {
      invoiceId: "0193b6a0-7c00-7000-8000-0000000000f1",
      number: 226,
      totalCents: 30_000,
      sentAt: "2026-12-28T16:00:00Z",
    } as unknown as NonNullable<JobListItem["unpaidInvoice"]>;
    const owed = job("Harbor", "2026-12-28T15:30:00Z", { ...DONE, unpaidInvoice });

    expect(rowOf(owed)).toMatchObject({
      price: "$300",
      paid: { color: "accepted", words: "Invoice sent" },
      canMarkPaid: false,
    });
    expect(rowOf(owed, { isUnpaidOnly: true })).toMatchObject({
      paid: null,
      canMarkPaid: true,
    });
  });

  it("Given a job closed as not paid, then its line says Not paid with what is owed, or no price; under Not paid it has Mark paid", () => {
    const notPaid = {
      amountCents: 20_000,
      taxBasisPoints: 825,
      taxCents: 1650,
      totalCents: 21_650,
    };
    const noPrice = { amountCents: null, taxBasisPoints: 825, taxCents: null, totalCents: null };
    const closed = { ...DONE, amountCents: null, paymentMethod: null };
    const priced = job("Harbor", "2026-12-28T15:30:00Z", { ...closed, notPaid });
    const free = job("Oak", "2026-12-28T15:30:00Z", { ...closed, notPaid: noPrice });

    const cell = { color: "late", words: "Not paid" };
    expect(rowOf(priced)).toMatchObject({ price: "$216.50", paid: cell, canMarkPaid: false });
    expect(rowOf(free)).toMatchObject({ price: "No price", paid: cell });
    expect(rowOf(free, { isUnpaidOnly: true })).toMatchObject({ paid: null, canMarkPaid: true });
  });

  it("Given a canceled job, an estimate that waits, no price and a job from a file, then each says so and invents nothing", () => {
    const canceled = rowOf(job("A", "2026-12-28T15:30:00Z", { status: "canceled" }));
    const estimate = rowOf(job("B", "2026-12-28T15:30:00Z", { waitingEstimateCents: 0 }));
    const noPrice = rowOf(job("C", "2026-12-28T20:30:00Z", { quotedPriceCents: null }));
    const free = rowOf(job("D", "2026-12-28T20:30:00Z", { quotedPriceCents: 0 }));
    const file = rowOf(
      job("E", "2026-12-20T18:00:00Z", { ...DONE, imported: true, techId: null, techName: "Joe" }),
    );

    expect(canceled).toMatchObject({ price: null, paid: null, canGive: false });
    expect(estimate).toMatchObject({ price: "$0", paid: { color: "waiting", words: "Estimate" } });
    expect(noPrice.price).toBeNull();
    expect(free.price).toBe("$0");
    // The file has a day and no time.
    expect(file).toMatchObject({ time: "Imported", tech: { shownName: "Joe" }, canGive: false });
  });

  it("Given a job with no customer's name, or done before its day, then the type is the name and the line says the day it was planned for", () => {
    const row = rowOf(
      job(null, "2026-12-28T14:00:00Z", {
        ...DONE,
        number: 1042,
        plannedStart: "2026-12-30T14:00:00Z",
      }),
    );

    expect(row.title.replace(/[^\w ]/g, "")).toBe("Lockout 1042");
    expect(row.line).toBe("18 Linden Ave, Springfield, Originally Dec 30");
  });

  it("Given the person does jobs too and has techs, then their own jobs say Owned by you; a business of one has no techs in its lines", () => {
    const mine = job("Grace", "2026-12-28T19:00:00Z", { techId: ME, techName: "Sam Carter" });

    expect(rowOf(mine).tech?.shownName).toBe("Owned by you");
    expect(rowOf(mine, { worksAlone: true })).toMatchObject({ tech: null, canGive: false });
    // Who did it before still shows.
    expect(rowOf(job("Tess", "2026-12-20T19:00:00Z", DONE), { worksAlone: true }).tech?.name).toBe(
      "Mike Reyes",
    );
    const open = job("Nina", "2026-12-28T20:15:00Z", NONE);
    expect(rowOf(open, { worksAlone: true }).canGive).toBe(true);
    expect(rowOf(open, { worksAlone: true }).step.words).toBe("Not taken");
    expect(rowOf(open).step.words).toBe("Needs a tech");
  });

  it("Given a person who can't assign, a tech who is there, a closed job and a removed tech, then any open job can go to another, and a removed one has a name", () => {
    const at = "2026-12-28T17:30:00Z";

    expect(rowOf(job("a", at), { canAssign: false }).canGive).toBe(false);
    expect(rowOf(job("b", at, { status: "arrived" })).canGive).toBe(true);
    expect(rowOf(job("e", at, DONE)).canGive).toBe(false);
    expect(rowOf(job("c", at, { status: "on_the_way" })).canGive).toBe(true);
    expect(rowOf(job("d", at, { techName: null })).tech?.shownName).toBe("Removed person");
  });
});

describe("the pills over the list", () => {
  const picked: JobFilters = { ...NO_FILTERS, date: "this_week", payments: ["cash"] };

  it("Given All, To do, Done or Not paid is pressed, then the list is asked for that, and the dates, techs and payments picked in Filters stay", () => {
    const withMike: JobFilters = { ...picked, techIds: [MIKE] };

    const todo = withPill(withMike, "todo", ME);
    expect(todo).toEqual({ ...withMike, view: null, status: "open" });
    // Pressed again it stays: a pill is one of a few, not on or off.
    expect(withPill(todo, "todo", ME)).toEqual(todo);
    expect(withPill(todo, "done", ME)).toEqual({ ...withMike, view: null, status: "done" });
    expect(withPill(todo, "unpaid", ME)).toEqual({ ...withMike, view: "unpaid", status: null });
    expect(withPill(todo, "all", ME)).toEqual(withMike);
    expect([todo, withPill(todo, "unpaid", ME), withMike].map((one) => pillOf(one, ME))).toEqual([
      "todo",
      "unpaid",
      "all",
    ]);
  });

  it("Given the person does jobs too and has techs, then there is a Mine pill", () => {
    const mine = withPill(picked, "mine", ME);

    expect(mine).toEqual({ ...picked, view: "all", status: null, techIds: [ME] });
    expect(pillOf(mine, ME)).toBe("mine");
    // Picked in Filters under Done it is a filter like any tech.
    const doneByMe: JobFilters = { ...picked, view: null, status: "done", techIds: [ME] };
    expect(withPill(doneByMe, "todo", ME).techIds).toEqual([ME]);
    // Another pill gives everyone's jobs back.
    expect(withPill(mine, "done", ME).techIds).toEqual([]);
    const words = (hasMine: boolean) =>
      pillsOf(NO_FILTERS, { me: ME, hasMine }).map(({ label }) => label);
    expect(words(true)).toEqual(["All", "Mine", "To do", "Done", "Not paid"]);
    expect(words(false)).toEqual(["All", "To do", "Done", "Not paid"]);
  });

  it("Given a link opened a view that no pill says (Needs you, In progress, Canceled), then a pill names it and any other leaves it", () => {
    const linked: JobFilters = { ...NO_FILTERS, view: "needs_you" };

    expect(pillOf(linked, ME)).toBe("needs_you");
    expect(pillsOf(linked, { me: ME, hasMine: false }).at(-1)?.label).toBe("Needs you");
    expect(withPill(linked, "needs_you", ME)).toEqual(linked);
    expect(withPill(linked, "all", ME)).toEqual(NO_FILTERS);
    const canceled: JobFilters = { ...NO_FILTERS, view: null, status: "canceled" };
    expect(pillOf(canceled, ME)).toBe("canceled");
  });
});
