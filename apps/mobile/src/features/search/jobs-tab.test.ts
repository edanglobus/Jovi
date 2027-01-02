// Spec: agent-os/specs/2026-12-23-1646-phone-jobs-v4 (B505): the Jobs tab's chips, what it asks, its groups,
// row words and buttons. The API picks, orders and counts; this only says it. The screen: jobs-screen.test.ts.
//
// Assumed door (`./jobs-tab`). TabFilters is { quick: "needs_you" | "in_progress" | "unpaid" | null, picks, q }; the
// Canceled chip is `picks.status === "canceled"`. View is { now, businessId, businesses, me }.
//   noFilters(); pressChip(id, filters); applyPicks(filters, picks)   the next TabFilters
//   jobsChips(ctx, businesses, filters, needsYouJobs)   { id, label, on }[] for FilterChips
//   jobsAsk(ctx, businesses, filters, cursor?)   { kind: "table" | "own", body }: searchJobsTable or searchJobs
//   jobGroups(page, view)   { id, title, count, rows }[]
//   ownRows(items, { ...view, timeZone })   a tech's rows
//   tableTotals(page, filters)   { jobs, total }, or null when no line shows
//   emptyCard(filters)   { title, action }, as stateCard
import {
  type BusinessActions,
  type JobListItem,
  type JobsTablePage,
  type JobsTableRow,
  onePage,
} from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { jobRowRoute, type Me } from "../job-routes";
import {
  allowedFilters,
  applyPicks,
  canCloseDone,
  emptyCard,
  isQuickChip,
  isQuiet,
  jobGroups,
  jobsAsk,
  jobsChips,
  noFilters,
  ownGroups,
  ownRows,
  ownTotals,
  pressChip,
  type TabFilters,
  tableTotals,
} from "./jobs-tab";
import { noPicks, picksOf, type SearchContext } from "./search";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a2";
const PHONE = "+12145550142";
const OWNER = ["job.view_all", "job.assign", "job.close", "team.manage", "customer.view"];
const TECH = ["job.accept", "job.update_status", "job.close"];

// Wednesday 2026-12-23, 3:00 PM in Chicago (UTC-6).
const NOW = new Date("2026-12-23T21:00:00.000Z");
const TODAY = "2026-12-23";
const ctx: SearchContext = { businessId: A, timeZone: "America/Chicago", today: TODAY };
const me: Me = {
  userId: DANI,
  jobRoute: (businessId, jobId) => ({ pathname: "/job/[jobId]", params: { jobId, businessId } }),
};
const roles = (actions: string[]) => ({ [A]: actions }) as BusinessActions;
const owner = roles(OWNER);
const tech = roles(TECH);
const view = (businesses = owner) => ({ now: NOW, businessId: A, businesses, me });

const filters = (parts: Partial<TabFilters> = {}): TabFilters => ({ ...noFilters(), ...parts });
const dani = { id: DANI, name: "Dani" };
const cashThisWeek = { ...noPicks(), date: "this_week", tech: dani, payment: "cash" } as const;

const job = (parts: Partial<JobsTableRow> = {}): JobsTableRow => ({
  id: "0193b6a0-7c00-7000-8000-000000000101",
  businessId: A,
  number: 1042,
  status: "accepted",
  urgent: false,
  jobType: { name: "Rekey", icon: "key" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000d1",
  customerName: "Omar Haddad",
  address: "2100 Ross Ave",
  techId: DANI,
  techName: "Dani",
  start: "2026-12-23T23:15:00.000Z",
  closedAt: null,
  amountCents: null,
  paymentMethod: null,
  unpaidInvoice: null,
  day: TODAY,
  quotedPriceCents: null,
  needsYou: null,
  lateSince: null,
  techPhone: null,
  ...parts,
});
const noTech = job({
  id: "0193b6a0-7c00-7000-8000-000000000102",
  status: "new",
  jobType: { name: "Car key", icon: "car" },
  customerName: "Kevin Brooks",
  techId: null,
  techName: null,
  start: "2026-12-23T21:00:00.000Z",
  needsYou: "no_tech",
});
const late = job({
  id: "0193b6a0-7c00-7000-8000-000000000103",
  jobType: { name: "Smart lock", icon: "lock" },
  customerName: "Linda Park",
  techId: CARLOS,
  techName: "Carlos",
  start: "2026-12-23T20:20:00.000Z",
  needsYou: "late",
  lateSince: "2026-12-23T20:20:00.000Z",
  techPhone: PHONE,
});
const notClosed = job({
  id: "0193b6a0-7c00-7000-8000-000000000104",
  status: "arrived",
  techId: CARLOS,
  techName: "Mike",
  day: "2026-12-21",
  start: "2026-12-21T16:00:00.000Z",
  needsYou: "not_closed",
  techPhone: PHONE,
});

/** A page with the groups the API would make of these jobs, unless the test says them. */
const page = (items: JobsTableRow[], parts: Partial<JobsTablePage> = {}): JobsTablePage => {
  const days = [...new Set(items.map((item) => (item.needsYou ? null : item.day)))];
  return {
    items,
    nextCursor: null,
    timeZone: "America/Chicago",
    today: TODAY,
    groups: days.map((day) => ({
      day,
      jobs: items.filter((item) => (item.needsYou ? null : item.day) === day).length,
      totalCents: 0,
    })),
    totals: {
      jobs: 23,
      totalCents: 400000,
      paidCents: 298000,
      unpaidCents: 0,
      stillToDoCents: 102000,
    },
    needsYouJobs: 0,
    allJobs: 128,
    ...parts,
  };
};

/** The one row a page with only this job shows. */
const rowOf = (item: JobsTableRow, businesses = owner) => {
  const row = jobGroups(page([item]), view(businesses))[0]?.rows[0];
  if (!row) throw new Error("The job has no row");
  return row;
};
const labels = (businesses: BusinessActions, on: TabFilters, needsYouJobs?: number) =>
  jobsChips(ctx, businesses, on, needsYouJobs).map((chip) => chip.label);
describe("a row's swipe (B929)", () => {
  const swiped = (item: JobsTableRow, businesses = owner) =>
    rowOf(item, businesses).swipe.map(({ id, label }) => [id, label]);

  // Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B996)
  it("Given a job a tech has, then Call that tech and Change tech, never more; with no number, its customer", () => {
    const withPhone = { ...late, techPhone: "+15125550100" };
    expect(swiped(withPhone).map(([id]) => id)).toEqual(["tech", "change"]);
    expect(rowOf(withPhone).swipe[0]).toMatchObject({ url: "tel:+15125550100" });
    expect(swiped({ ...late, techPhone: null })).toEqual([
      ["customer", "Call Linda"],
      ["change", "Change tech"],
    ]);
  });

  it("Given a canceled job, one from a file or a job with no customer, then no call", () => {
    for (const parts of [
      { status: "canceled" as const },
      { imported: true },
      { customerName: null },
    ])
      expect(swiped({ ...late, needsYou: null, ...parts }).map(([id]) => id)).not.toContain(
        "customer",
      );
  });

  it("Given someone who may not see customers, then no call", () => {
    const some = roles(OWNER.filter((action) => action !== "customer.view"));
    expect(swiped(late, some).map(([id]) => id)).not.toContain("customer");
  });
});

const chipsOn = (on: TabFilters) =>
  jobsChips(ctx, owner, on, 0)
    .filter((chip) => chip.on)
    .map((chip) => chip.label);

describe("the list", () => {
  it("Given jobs that need the owner, when Jobs opens, then they are on top with their one button, then what is still to do today", () => {
    const groups = jobGroups(page([noTech, late, job()]), view());

    expect(groups.map((group) => [group.title, group.count])).toEqual([
      ["Needs you", "2"],
      ["Still to do today", "1"],
    ]);
    expect(groups[0]?.rows.map((row) => row.button?.label)).toEqual(["Assign", "Call"]);
    expect(groups[1]?.rows.map((row) => row.button)).toEqual([null]);
  });

  it("Given groups of today, tomorrow, yesterday and other days, then each has its title and the API's count; with nothing in Needs you, today's is Today", () => {
    const days = [TODAY, "2026-12-24", "2026-12-26", "2026-12-22"];
    const items = days.map((day, index) => job({ id: `job-${index}`, day }));
    const groups = days.map((day, index) => ({ day, jobs: 30 + index, totalCents: 0 }));

    const shown = jobGroups(page(items, { groups }), view());

    expect(shown.map((group) => [group.title, group.count])).toEqual([
      ["Today", "30"],
      ["Tomorrow", "31"],
      ["Sat, Dec 26", "32"],
      ["Yesterday", "33"],
    ]);
  });

  // Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs
  it("Given today under way, then Now, Still to do today and Done or canceled today are groups with their own count, in this order", () => {
    const items = [
      job({ id: "first", status: "done", amountCents: 9500 }),
      job({ id: "off", status: "canceled" }),
      job({ id: "here", status: "arrived" }),
      job({ id: "next" }),
      job({ id: "driving", status: "on_the_way" }),
      job({ id: "tomorrow", day: "2026-12-24" }),
    ];

    const groups = jobGroups(page(items), view());

    expect(groups.map((group) => [group.title, group.count, group.isFinished])).toEqual([
      ["Now", "2", false],
      ["Still to do today", "1", false],
      ["Done or canceled today", "2", true],
      ["Tomorrow", "1", false],
    ]);
  });

  it('Given only done jobs in it, then the group is "Done today"', () => {
    const [group] = jobGroups(page([job({ status: "done" })]), view());

    expect(group?.title).toBe("Done today");
  });

  it("Given Done today, then it starts closed, but not when it is all there is or the list is narrowed", () => {
    const done = job({ id: "first", status: "done" });
    const both = jobGroups(page([done, job()]), view());

    expect(canCloseDone(both, noFilters())).toBe(true);
    expect(canCloseDone(jobGroups(page([done]), view()), noFilters())).toBe(false);
    expect(canCloseDone(both, filters({ q: "Ross" }))).toBe(false);
  });

  it("Given a group that runs over two pages, when the next page is read, then it is still one group and no job shows twice", () => {
    const groups = [{ day: TODAY, jobs: 3, totalCents: 0 }];
    const first = page([job({ id: "a" }), job({ id: "b" })], { groups, nextCursor: "next" });
    const second = page([job({ id: "b" }), job({ id: "c" })], { groups });
    const read = onePage([first, second]) as JobsTablePage;

    const shown = jobGroups(read, view());

    expect(shown).toHaveLength(1);
    expect(shown[0]?.count).toBe("3");
    expect(shown[0]?.rows.map((row) => row.id)).toEqual(["a", "b", "c"]);
  });

  it("Given a job with no tech today and one on another day, then the lines say the time, and the day too when it is not today", () => {
    const today = rowOf(noTech);
    const other = rowOf({ ...noTech, day: "2026-12-26", start: "2026-12-26T21:00:00.000Z" });

    expect(today).toMatchObject({
      title: "Kevin Brooks, Car key",
      line: "3:00 PM, no tech yet",
      tone: "warning",
    });
    expect(other).toMatchObject({ line: "Dec 26, 3:00 PM, no tech yet", tone: "warning" });
  });

  it("Given a late job, then the line says Carlos is 40 min late; on the way before its start, it says how long on the way and not late", () => {
    const isLate = rowOf(late);
    const driving = rowOf({
      ...late,
      status: "on_the_way",
      start: "2026-12-23T22:00:00.000Z",
      lateSince: "2026-12-23T19:55:00.000Z",
    });

    expect(isLate).toMatchObject({ line: "Carlos is 40 min late", tone: "error" });
    expect(driving).toMatchObject({ line: "Carlos, on the way for 1 h 5 min", tone: "warning" });
  });

  it("Given the owner's own job that is late or not closed, then it says it is theirs, not their name", () => {
    const own = (item: JobsTableRow) => rowOf({ ...item, techId: me.userId });

    expect(own(late)).toMatchObject({ line: "Owned by you, 40 min late", tone: "error" });
    expect(own(notClosed)).toMatchObject({ line: "Dec 21, you didn't close it" });
  });

  it("Given a job from an earlier day that is not closed, then the line says the day and who didn't close it", () => {
    const row = rowOf(notClosed);

    expect(row).toMatchObject({ line: "Dec 21, Mike didn't close it", tone: "warning" });
  });

  it("Given any other job, then the line says time and tech, and the status word when its group does not", () => {
    const withTech = rowOf(job());
    const canceledNoTech = rowOf(job({ status: "canceled", techId: null, techName: null }));

    expect(withTech).toMatchObject({ line: "5:15 PM, Dani", tone: "neutral" });
    expect(canceledNoTech.line).toBe("5:15 PM, Canceled");
    expect(rowOf(job({ day: "2026-12-24" })).line).toBe("5:15 PM, Dani, Accepted");
    expect(rowOf(job({ status: "arrived" })).line).toBe("5:15 PM, Dani, Arrived");
    expect(rowOf(job({ status: "done" })).line).toBe("5:15 PM, Dani");
  });

  it("Given any other job, then the end says the told $130 when open, $185 when done and nothing when canceled or with no price", () => {
    const amounts = [
      job({ quotedPriceCents: 13000 }),
      job({ status: "done", amountCents: 18500 }),
      job({ status: "canceled" }),
      job(),
    ].map((item) => rowOf(item).amount);

    expect(amounts).toEqual(["$130", "$185", null, null]);
  });

  it("Given a price with cents, then the cents show: money is never rounded away", () => {
    const amounts = [
      job({ quotedPriceCents: 12950 }),
      job({ status: "done", amountCents: 18505 }),
    ].map((item) => rowOf(item).amount);

    expect(amounts).toEqual(["$129.50", "$185.05"]);
  });

  it("Given a job without a customer name, then the title is the job type and number", () => {
    const row = rowOf({ ...noTech, customerName: null });

    expect(row.title).toBe("Car key #1042");
  });
});

describe("the one button", () => {
  it("Given a job with no tech, when Assign is pressed, then Who should take it? opens for that job", () => {
    const { button } = rowOf(noTech);

    expect(button).toMatchObject({
      kind: "assign",
      label: "Assign",
      route: { pathname: "/who-takes-it/[jobId]", params: { jobId: noTech.id, businessId: A } },
    });
  });

  it("Given an owner who works alone, then a job nobody has says Take it, with no word of a tech (B1017)", () => {
    const row = jobGroups(page([noTech]), { ...view(), worksAlone: true })[0]?.rows[0];

    expect(row?.button).toMatchObject({ kind: "assign", label: "Take it" });
    expect(row?.button?.name).toContain(row?.title);
    expect(row?.look.line).not.toContain("tech");
    expect(row?.look.line).toMatch(/\d:\d\d [AP]M$/);
  });

  it("Given a late or not closed job with the tech's phone, when Call is pressed, then it calls that phone; with no phone there is no button", () => {
    const buttons = [late, notClosed].map((item) => rowOf(item).button);
    const noPhone = [late, notClosed].map((item) => rowOf({ ...item, techPhone: null }).button);

    for (const button of buttons) {
      expect(button).toMatchObject({ kind: "call", label: "Call", url: `tel:${PHONE}` });
    }
    expect(noPhone).toEqual([null, null]);
  });

  it("Given two rows with Assign or Call, then each button is read with the job it is about", () => {
    const rows = [noTech, late, { ...late, customerName: null }].map((item) => rowOf(item));

    for (const { title, button } of rows) {
      expect(button?.name).toContain(title);
      expect(button?.name).toContain(button?.label);
    }
  });

  it("Given a row with a button, when its words are pressed, then the job opens as before", () => {
    const row = rowOf(noTech);

    expect(row.button).not.toBeNull();
    expect(row.opens).toEqual({
      pathname: "/owner-job/[jobId]",
      params: { jobId: noTech.id, businessId: A },
    });
    expect(row.opens).toEqual(jobRowRoute(noTech, OWNER, A, me));
  });
});

describe("chips, search and filters", () => {
  it("Given the In progress chip, when pressed, then only On the way and Arrived jobs show", () => {
    const pressed = pressChip("in_progress", noFilters());

    const ask = jobsAsk(ctx, owner, pressed);

    expect(ask).toEqual({
      kind: "table",
      body: { businessId: A, withUnpaid: true, statuses: ["on_the_way", "arrived"] },
    });
    expect(chipsOn(pressed)).toEqual(["In progress"]);
  });

  it("Given the Needs you chip, when pressed, then only jobs that need you are asked for; its count is the API's, and at 0 it has no number", () => {
    const pressed = pressChip("needs_you", noFilters());

    const ask = jobsAsk(ctx, owner, pressed, "next");

    expect(ask).toEqual({
      kind: "table",
      body: { businessId: A, withUnpaid: true, needsYou: true, cursor: "next" },
    });
    expect(labels(owner, pressed, 3)).toContain("Needs you 3");
    expect(labels(owner, pressed, 0)).toContain("Needs you");
    expect(labels(owner, pressed, undefined)).toContain("Needs you");
  });

  it("Given a status picked in the sheet, when a chip is pressed, then that status goes and date, tech and payment stay", () => {
    const picked = filters({ picks: { ...cashThisWeek, status: "done" }, q: "ross" });

    const next = ["all", "needs_you", "in_progress", "canceled"].map((id) => pressChip(id, picked));

    expect(next).toEqual([
      { quick: null, picks: { ...cashThisWeek, status: null }, q: "ross" },
      { quick: "needs_you", picks: { ...cashThisWeek, status: null }, q: "ross" },
      { quick: "in_progress", picks: { ...cashThisWeek, status: null }, q: "ross" },
      { quick: null, picks: { ...cashThisWeek, status: "canceled" }, q: "ross" },
    ]);
  });

  it("Given a chip on, when Show or a saved set is pressed, then the list has exactly the sheet's or the set's filters", () => {
    const on = filters({ quick: "needs_you", q: "ross" });
    const set = picksOf(
      {
        id: "0193b6a0-7c00-7000-8000-000000000301",
        businessId: A,
        name: "Canceled",
        filters: { statuses: ["canceled"] },
        updatedAt: "2026-12-15T10:00:00.000Z",
      },
      [dani],
    );

    const shown = applyPicks(on, cashThisWeek);
    const fromSet = applyPicks(on, set);

    expect(shown).toEqual({ quick: null, picks: cashThisWeek, q: "ross" });
    expect(jobsAsk(ctx, owner, fromSet).body).toEqual({
      businessId: A,
      withUnpaid: true,
      q: "ross",
      statuses: ["canceled"],
    });
    expect(chipsOn(fromSet)).toContain("Canceled");
    expect(chipsOn(fromSet)).not.toContain("Needs you");
  });

  it("Given a name, phone or address, when searched, then matching jobs of every day show", () => {
    const searched = ["Linda", "214 555", "Ross Ave"].map(
      (q) => jobsAsk(ctx, owner, filters({ q })).body,
    );

    expect(searched).toEqual([
      { businessId: A, withUnpaid: true, q: "Linda" },
      { businessId: A, withUnpaid: true, q: "214 555" },
      { businessId: A, withUnpaid: true, q: "Ross Ave" },
    ]);
  });

  it("Given a search with a chip and picks on, then all of them are asked for together", () => {
    const on = filters({ quick: "in_progress", picks: { ...noPicks(), tech: dani }, q: "Ross" });

    const ask = jobsAsk(ctx, owner, on);

    expect(ask.body).toEqual({
      businessId: A,
      withUnpaid: true,
      q: "Ross",
      techIds: [DANI],
      statuses: ["on_the_way", "arrived"],
    });
  });

  it("Given filters picked, then a chip per pick follows the five, and Filters with its count is last", () => {
    const none = labels(owner, noFilters(), 0);
    const picked = labels(owner, filters({ picks: cashThisWeek }), 0);

    expect(none).toEqual(["All", "Needs you", "In progress", "Not paid", "Canceled", "Filters"]);
    expect(picked).toEqual([
      "All",
      "Needs you",
      "In progress",
      "Not paid",
      "Canceled",
      "This week",
      "Dani",
      "Cash",
      "Filters, 3",
    ]);
  });

  it("Given an owner with nothing narrowed, then no totals line shows; with a search, chip or pick it does", () => {
    const read = page([job()]);
    const narrowed = [
      filters({ q: "Ross" }),
      filters({ quick: "in_progress" }),
      filters({ picks: cashThisWeek }),
    ];

    const line = tableTotals(read, noFilters());
    const lines = narrowed.map((on) => tableTotals(read, on));

    expect(line).toBeNull();
    // The money is the done jobs', without the quotes.
    for (const one of lines) expect(one).toEqual({ jobs: "23 jobs", total: "$2,980 total" });
  });
});

// Spec: agent-os/specs/2026-12-26-0615-phone-unpaid (B589).
describe("unpaid invoices", () => {
  const owes = (totalCents: number) => ({ id: "invoice-1", number: 1042, totalCents });
  const unpaidDone = (parts: Partial<JobsTableRow> = {}) =>
    job({
      status: "done",
      customerName: "Grace Kim",
      jobType: { name: "Lock change", icon: "lock" },
      day: "2026-12-19",
      start: "2026-12-19T16:00:00.000Z",
      amountCents: 9500,
      needsYou: "unpaid",
      techPhone: PHONE,
      unpaidInvoice: owes(9500),
      ...parts,
    });
  const totals = (jobs: number, paidCents: number, unpaidCents: number) =>
    page([job()], {
      totals: {
        jobs,
        totalCents: paidCents + unpaidCents,
        paidCents,
        unpaidCents,
        stillToDoCents: 0,
      },
    });

  it("Given Unpaid is pressed, then the ask has `unpaid: true` and no statuses, a picked status goes, and date, tech, payment and search stay", () => {
    const picked = filters({ picks: { ...cashThisWeek, status: "done" }, q: "ross" });

    const pressed = pressChip("unpaid", picked);
    const ask = jobsAsk(ctx, owner, pressChip("unpaid", noFilters()));

    expect(isQuickChip("unpaid")).toBe(true);
    expect(pressed).toEqual({
      quick: "unpaid",
      picks: { ...cashThisWeek, status: null },
      q: "ross",
    });
    expect(ask).toEqual({
      kind: "table",
      body: { businessId: A, withUnpaid: true, unpaid: true },
    });
    expect(chipsOn(pressChip("unpaid", noFilters()))).toEqual(["Not paid"]);
  });

  it("Given money paid and unpaid, then the line says both; only unpaid says that alone, with nothing unpaid it is as before", () => {
    const on = pressChip("unpaid", noFilters());

    const lines = [totals(2, 0, 19784), totals(8, 83500, 9500), totals(8, 83500, 0)].map((read) =>
      tableTotals(read, on),
    );

    expect(lines).toEqual([
      { jobs: "2 jobs", total: "$197.84 not paid" },
      { jobs: "8 jobs", total: "$835 paid, $95 not paid" },
      { jobs: "8 jobs", total: "$835 total" },
    ]);
  });

  it("Given an unpaid done job, then it is under Needs you with its money and day, the time when it is of today, and Mark paid", () => {
    const groups = jobGroups(page([unpaidDone(), job()]), view());
    const today = rowOf(unpaidDone({ day: TODAY, start: "2026-12-23T16:00:00.000Z" }));

    expect(groups[0]).toMatchObject({ title: "Needs you", count: "1" });
    expect(groups[0]?.rows[0]).toMatchObject({
      title: "Grace Kim, Lock change",
      line: "$95 not paid, Dec 19",
      tone: "warning",
      amount: null,
      button: {
        kind: "paid",
        label: "Mark paid",
        name: "Mark paid for Grace Kim, Lock change",
        toPay: { invoice: owes(9500) },
      },
    });
    expect(today.line).toBe("$95 not paid, 10:00 AM");
  });

  it("Given an invoice total with tax, then the row says that, not the job's amount", () => {
    const row = rowOf(unpaidDone({ unpaidInvoice: owes(10284) }));

    expect(row.line).toBe("$102.84 not paid, Dec 19");
    expect(row.amount).toBeNull();
  });

  it("Given an unpaid open or canceled job, then its line starts with the money, in amber, and it has Mark paid and no other amount", () => {
    const open = rowOf(job({ quotedPriceCents: 13000, unpaidInvoice: owes(9500) }));
    const canceled = rowOf(job({ status: "canceled", unpaidInvoice: owes(9500) }));

    expect(open).toMatchObject({
      line: "$95 not paid, 5:15 PM, Dani",
      tone: "warning",
      amount: null,
      button: { kind: "paid" },
    });
    expect(canceled).toMatchObject({
      line: "$95 not paid, 5:15 PM, Dani, Canceled",
      button: { kind: "paid" },
    });
  });

  it("Given a late unpaid job, then its button is Call and its line ends with the money; with no phone it is Mark paid", () => {
    const unpaid = { ...late, unpaidInvoice: owes(9500) };

    const call = rowOf(unpaid);
    const noPhone = rowOf({ ...unpaid, techPhone: null });
    const assign = rowOf({ ...noTech, unpaidInvoice: owes(9500) });

    expect(call).toMatchObject({
      line: "Carlos is 40 min late, $95 not paid",
      tone: "error",
      button: { kind: "call" },
    });
    expect(noPhone.button?.kind).toBe("paid");
    expect(assign.button?.kind).toBe("assign");
  });

  it("Given a done job that is not unpaid, then its row is as before", () => {
    const row = rowOf(job({ status: "done", amountCents: 9500 }));

    expect(row).toMatchObject({
      line: "5:15 PM, Dani",
      tone: "neutral",
      amount: "$95",
      button: null,
    });
  });

  it("Given Unpaid alone and no job, then it says Everyone has paid with its second line; with a search too, No jobs match", () => {
    const alone = emptyCard(filters({ quick: "unpaid" }));
    const searched = emptyCard(filters({ quick: "unpaid", q: "Ross" }));

    expect(alone).toMatchObject({
      title: "Everyone has paid",
      body: "Jobs a customer still has to pay for show here.",
      action: { kind: "clear", label: "Clear filters" },
    });
    expect(searched.title).toBe("No jobs match");
  });

  it("Given a tech, or someone without `job.close`, then there is no Unpaid chip, one that was on is ignored, and a tech's row has no Mark paid", () => {
    const office = roles(["job.view_all", "team.manage"]);
    const on = filters({ quick: "unpaid" });
    const mine = { ...unpaidDone(), day: undefined };

    const [row] = ownRows([mine as JobListItem], { ...view(tech), timeZone: ctx.timeZone });

    expect([labels(tech, noFilters()), labels(office, noFilters())].flat()).not.toContain(
      "Not paid",
    );
    expect(allowedFilters(tech, A, on).quick).toBeNull();
    expect(allowedFilters(office, A, on).quick).toBeNull();
    expect(allowedFilters(owner, A, on)).toEqual(on);
    expect(row).toMatchObject({ line: "Dec 19, 10:00 AM, Done", amount: "$95", button: null });
  });
});

describe("states", () => {
  it("Given an empty list, then a search, chip or pick says No jobs match and Clear filters clears all of it", () => {
    const narrowed = [
      filters({ q: "Ross" }),
      filters({ quick: "in_progress" }),
      filters({ picks: cashThisWeek }),
      filters({ quick: "needs_you", q: "Ross" }),
      filters({ quick: "needs_you", picks: cashThisWeek }),
    ];

    const cards = narrowed.map(emptyCard);
    const cleared = noFilters();

    for (const card of cards) {
      expect(card).toMatchObject({
        title: "No jobs match",
        action: { kind: "clear", label: "Clear filters" },
      });
    }
    expect(cleared).toEqual({ quick: null, picks: noPicks(), q: "" });
  });

  it("Given an empty list, then Needs you alone says Nothing needs you right now; nothing on says it is quiet, with the sleeping picture (B541)", () => {
    const needsYou = emptyCard(filters({ quick: "needs_you" }));
    const nothingOn = emptyCard(noFilters());

    expect(needsYou.title).toBe("Nothing needs you right now");
    expect(nothingOn).toEqual({ title: "Quiet. Too quiet.", action: null, pose: "asleep" });
    expect(needsYou.pose).toBeUndefined();
  });
});

describe("isQuiet (B541)", () => {
  it("Given an empty list or no internet, then it is quiet only with no words typed and nothing picked", () => {
    const quiet = isQuiet("empty", "", noFilters());
    const typing = isQuiet("empty", "oak", noFilters());
    const picked = isQuiet("empty", "", filters({ quick: "needs_you" }));
    const offline = isQuiet("offline", "", noFilters());
    const pickedOffline = isQuiet("offline", "", filters({ quick: "needs_you" }));
    const loading = isQuiet("loading", "", noFilters());

    expect([quiet, offline]).toEqual([true, true]);
    expect([typing, picked, pickedOffline, loading]).toEqual([false, false, false, false]);
  });
});

describe("permissions", () => {
  const mine: JobListItem = {
    id: "0193b6a0-7c00-7000-8000-000000000105",
    businessId: A,
    number: 1043,
    status: "accepted",
    urgent: false,
    jobType: { name: "Rekey", icon: "key" },
    customerId: "0193b6a0-7c00-7000-8000-0000000000d1",
    customerName: "Omar Haddad",
    address: null,
    techId: DANI,
    techName: "Dani",
    start: "2026-12-10T21:00:00.000Z",
    closedAt: null,
    amountCents: null,
    paymentMethod: null,
    unpaidInvoice: null,
  };

  it("Given a tech, when Jobs opens, then `searchJobs` is asked and never `searchJobsTable`, and there is no Needs you chip", () => {
    const every = ["all", "in_progress", "canceled"].map((id) => pressChip(id, noFilters()));

    const asks = every.map((on) => jobsAsk(ctx, tech, on));

    expect(asks.map((ask) => ask.kind)).toEqual(["own", "own", "own"]);
    expect(asks[0]?.body).toEqual({ businessId: A });
    expect(labels(tech, noFilters())).toEqual(["All", "In progress", "Canceled", "Filters"]);
  });

  it("Given Needs you was on, when `job.view_all` is taken away, then it is ignored: All is on and an empty list says it is quiet", () => {
    const pressed = filters({ quick: "needs_you" });

    const left = allowedFilters(tech, A, pressed);
    const chips = jobsChips(ctx, tech, left, undefined);

    expect(left).toEqual(noFilters());
    expect(jobsAsk(ctx, tech, left)).toEqual({ kind: "own", body: { businessId: A } });
    expect(chips.filter((chip) => chip.on).map((chip) => chip.label)).toEqual(["All"]);
    expect(emptyCard(left).title).toBe("Quiet. Too quiet.");
    expect(allowedFilters(owner, A, pressed)).toEqual(pressed);
    expect(allowedFilters(tech, A, filters({ quick: "in_progress" })).quick).toBe("in_progress");
  });

  // Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs
  describe("a tech's own days", () => {
    const at = (id: string, start: string, parts: Partial<JobListItem> = {}): JobListItem => ({
      ...mine,
      id,
      start,
      address: "14 Park Row, Springfield, NJ 07081",
      ...parts,
    });
    // Newest first, as the API gives them. It is 3:00 PM on Wednesday, December 23.
    const items = [
      at("sat", "2026-12-26T16:00:00.000Z"),
      at("tomorrow-late", "2026-12-24T20:00:00.000Z"),
      at("tomorrow", "2026-12-24T16:00:00.000Z"),
      at("evening", "2026-12-24T00:00:00.000Z"),
      at("here", "2026-12-23T20:30:00.000Z", { status: "arrived" }),
      at("closed", "2026-12-23T15:00:00.000Z", { status: "done", amountCents: 18500 }),
      at("left-open", "2026-12-22T16:00:00.000Z"),
      at("old", "2026-12-20T16:00:00.000Z", { status: "canceled" }),
    ];
    const own = { ...view(tech), timeZone: ctx.timeZone };
    const groups = (some: readonly JobListItem[] = items, hasMore = false) =>
      ownGroups(some, own, hasMore);

    it("Given jobs of several days, then now is first, then today and the days ahead soonest first, then what is behind", () => {
      expect(groups().map((group) => [group.title, group.rows.map((row) => row.id)])).toEqual([
        ["Now", ["here"]],
        ["Today", ["evening"]],
        ["Tomorrow", ["tomorrow", "tomorrow-late"]],
        ["Sat, Dec 26", ["sat"]],
        ["Done today", ["closed"]],
        ["Yesterday", ["left-open"]],
        ["Sun, Dec 20", ["old"]],
      ]);
    });

    it("Given a row, then an open one says the time and the street, and a job left open on a day before says so", () => {
      const line = (id: string) =>
        groups()
          .flatMap((group) => group.rows)
          .find((row) => row.id === id);

      expect(line("evening")?.line).toBe("6:00 PM, 14 Park Row, Springfield");
      expect(line("here")?.line).toBe("2:30 PM, 14 Park Row, Springfield, Arrived");
      expect(line("closed")).toMatchObject({ line: "9:00 AM, Done", amount: "$185" });
      expect(line("left-open")).toMatchObject({
        line: "10:00 AM, not closed yet",
        tone: "warning",
      });
    });

    it("Given a job under way since a day before, then its row in Now says that day", () => {
      const [now] = groups([at("since", "2026-12-20T16:00:00.000Z", { status: "arrived" })]);

      expect(now?.title).toBe("Now");
      expect(now?.rows[0]?.line).toBe("Dec 20, 10:00 AM, not closed yet");
    });

    it("Given the days ahead may not all be read, then it is one list, newest first; once a day before today is read, the days", () => {
      const ahead = items.slice(0, 5);

      expect(groups(ahead, true).map((group) => group.rows.length)).toEqual([5]);
      expect(groups(ahead, true)[0]?.rows[0]?.line).toBe("Dec 26, 10:00 AM, Accepted");
      expect(groups(ahead, false).length).toBe(4);
      expect(groups(items, true).length).toBe(7);
    });

    it("Given nothing narrowed, then no count and total show; with a chip or a search they do", () => {
      const totals = [{ businessId: A, jobs: 7, amountCents: 24500 }];

      expect(ownTotals(totals, A, noFilters())).toBeNull();
      expect(ownTotals(totals, A, filters({ q: "Ross" }))).toEqual({
        jobs: "7 jobs",
        total: "$245 total",
      });
    });
  });

  it("Given a tech, when Jobs opens, then their rows have no groups, no Assign and no Call", () => {
    const done = { ...mine, id: "done", status: "done", amountCents: 18500 } as const;

    const rows = ownRows([mine, done], { ...view(tech), timeZone: ctx.timeZone });

    expect(rows[0]).toMatchObject({
      title: "Omar Haddad, Rekey",
      line: "Dec 10, 3:00 PM, not closed yet",
      amount: null,
      button: null,
      opens: { pathname: "/job/[jobId]", params: { jobId: mine.id, businessId: A } },
    });
    expect(rows[1]).toMatchObject({ amount: "$185", button: null, opens: null });
  });

  it("Given a job done before its planned day, then its row says that day too, in both lists (B627)", () => {
    const early = { status: "done", plannedStart: "2026-12-13T21:00:00.000Z" } as const;

    const [own] = ownRows([{ ...mine, ...early }], { ...view(tech), timeZone: ctx.timeZone });
    const shared = rowOf(job({ ...early, needsYou: null }));

    expect(own?.line).toBe("Dec 10, 3:00 PM, Done, Originally Dec 13");
    expect(shared?.line).toContain("Originally Dec 13");
  });

  it("Given `job.view_all` in business A only, when business B shows, then the tech's list shows", () => {
    const both = { [A]: OWNER, [B]: TECH } as BusinessActions;
    const onB = { ...ctx, businessId: B };

    const ask = jobsAsk(onB, both, noFilters());
    const chips = jobsChips(onB, both, noFilters(), 3).map((chip) => chip.label);

    expect(ask).toEqual({ kind: "own", body: { businessId: B } });
    expect(chips.join()).not.toContain("Needs you");
  });

  it("Given `job.view_all` without `job.assign`, then no row has Assign", () => {
    const office = roles(["job.view_all", "team.manage"]);

    const row = rowOf(noTech, office);

    expect(row).toMatchObject({ line: "3:00 PM, no tech yet", button: null });
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md (B721).
describe("Jobs tab: tax", () => {
  it("R24. Given a done row with tax on the Jobs tab, then it shows amount + tax; an open row its quote as before", () => {
    const done = job({ status: "done", amountCents: 10000, taxCents: 825 });
    const older = job({ id: "older", status: "done", amountCents: 10000 });
    const open = job({ id: "open", quotedPriceCents: 13000, taxCents: null });
    const zone = { ...view(tech), timeZone: ctx.timeZone };

    // Still to do is over Done today.
    const shared = jobGroups(page([done, older, open]), view()).flatMap((group) => group.rows);
    const own = ownRows([done, older, open], zone);

    expect(shared.map((row) => row.amount)).toEqual(["$130", "$108.25", "$100"]);
    expect(own.map((row) => row.amount)).toEqual(["$108.25", "$100", null]);
  });
});
