// Spec: agent-os/specs/2026-12-28-1400-servlex-look ("Money and Insights on the phone", B912): what the new
// Money says. How its screens look is checked beside the approved pictures.
import type { JobsToSettle, ListedBalance, ListedLedgerEntry } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import { unpaidJobRow } from "./jobs-to-settle";
import { explains } from "./ledger-lines";
import { type WhyLook, whyLine } from "./lines";
import { lookBackRows } from "./look-back";
import { aloneBar, moneyBar, techRows } from "./owner-balances";
import { settleDialog } from "./settle";

// Their doors bring screens, which don't load in node.
vi.mock("../history", () => ({ historyLookBack: () => ({ id: "history" }) }));
vi.mock("../insights", () => ({
  insightsLookBack: () => null,
  myMonthLookBack: () => ({ id: "my-month" }),
}));
vi.mock("../settle-ups", () => ({
  settleUpsLookBack: () => null,
  mySettleUpsLookBack: () => ({ id: "settle-ups" }),
}));

const id = (end: string) => `0193b6a0-7c00-7000-8000-0000000000${end}`;
const ZONE = "America/Chicago";
const balance = (end: string, techName: string, cents: number, jobs = 1): ListedBalance => ({
  techId: id(end),
  techName,
  balanceCents: cents,
  jobs,
  settledAt: "2026-12-18T18:00:00.000Z",
});
const TEAM = [
  balance("e1", "Mike Reyes", -83475, 7),
  balance("e2", "Chris Lane", 17600, 2),
  balance("e3", "Dana Stone", 10500),
  balance("e4", "Leo Marsh", 0, 0),
];
const LOOK = { actions: ["settlement.manage"], timeZone: ZONE };

describe("who owes whom", () => {
  it("Given balances, then there is one row per tech, the largest first, which says who owes", () => {
    const rows = techRows(TEAM, LOOK);

    expect(rows[0]).toEqual({
      techId: id("e1"),
      name: "Mike Reyes",
      title: "Mike",
      line: "7 jobs, owes you",
      amount: "$834.75",
      settle: { label: "Settle", spoken: "Settle up with Mike Reyes" },
    });
    expect(rows.slice(1).map(({ title, line, amount }) => [title, line, amount])).toEqual([
      ["Chris", "2 jobs, you owe", "$176.00"],
      ["Dana", "1 job, you owe", "$105.00"],
      ["Leo", "Last settled Fri, Dec 18", undefined],
    ]);
  });

  it("Given two techs with one first name, then each has a letter more", () => {
    const rows = techRows(
      [balance("e1", "Mike Reyes", -100), balance("e2", "Mike Tan", -50)],
      LOOK,
    );
    expect(rows.map(({ title }) => title)).toEqual(["Mike R.", "Mike T."]);
  });

  it("Given a person who may not settle, then no row has Settle; given no job behind it, then only who owes", () => {
    const rows = techRows([...TEAM, balance("e5", "Ana", 100, 0)], { ...LOOK, actions: [] });
    expect(rows.every(({ settle }) => settle === null)).toBe(true);
    expect(rows.find(({ title }) => title === "Ana")?.line).toBe("You owe");
  });
});

describe("the blue bar", () => {
  const list = {
    counts: { all: 10 },
    totals: { customersOweCents: 162550 },
    groups: [{ kind: "customers", jobs: [], jobCount: 4 }],
  } as unknown as JobsToSettle;

  it("Given open money, then it says what comes in, with what you owe, what isn't paid and the jobs under it", () => {
    expect(moneyBar(TEAM, list, "Settle-up day is Friday")).toEqual({
      title: "Your techs owe you $834.75",
      line: "Settle-up day is Friday",
      numbers: [
        { label: "You owe", value: "$281" },
        { label: "Not paid", value: "$1,625.50" },
        { label: "To settle", value: "10 jobs" },
      ],
    });
  });

  it("Given only customers owe, or nothing is open, then it says that; what is not read is left out", () => {
    expect(moneyBar([], list, null).title).toBe("Customers owe you $1,625.50");
    expect(moneyBar([], undefined, null)).toEqual({
      title: "All settled",
      line: undefined,
      numbers: [{ label: "You owe", value: "$0" }],
    });
  });
});

describe("customers who didn't pay", () => {
  const job = (parts: object) =>
    ({
      jobId: id("c1"),
      jobNumber: 1042,
      jobTypeName: "Rekey",
      customerName: "Delmar Jewelers",
      address: "14 Main St",
      closedAt: "2026-12-29T15:00:00.000Z",
      cents: 45000,
      invoice: null,
      notPaid: { totalCents: 45000 },
      ...parts,
    }) as unknown as JobsToSettle["groups"][number]["jobs"][number];
  const look = { ...LOOK, now: new Date("2026-12-29T18:00:00.000Z") };
  const said = (parts: object, timeZone: string | undefined = ZONE) => {
    const { title, line, amount, isLate } = unpaidJobRow(job(parts), { ...look, timeZone });
    return [title, line, amount, isLate];
  };

  it("Given one, then it says who, how long and how much, red after a week", () => {
    expect(said({ closedAt: "2026-12-10T18:00:00.000Z" })).toEqual([
      "Delmar Jewelers",
      "19 days ago",
      "$450.00",
      true,
    ]);
    expect(said({})).toEqual(["Delmar Jewelers", "Today", "$450.00", false]);
    expect(said({ closedAt: "2026-12-28T18:00:00.000Z" })[1]).toBe("Yesterday");
    expect(unpaidJobRow(job({}), look).toPay).toHaveProperty("job");
  });

  it("Given no price yet, then it says so; given the zone is not read, then no wait is said", () => {
    expect(said({ notPaid: { totalCents: null } })[2]).toBe("No price yet");
    expect(unpaidJobRow(job({}), { ...look, timeZone: undefined }).line).toBeUndefined();
  });
});

describe("why this amount", () => {
  const entry = (pay: ListedLedgerEntry["pay"], cents: number, parts = {}) =>
    ({
      id: id("f1"),
      kind: "job",
      cents,
      jobId: id("c1"),
      createdAt: "2026-12-20T18:00:00.000Z",
      jobTypeName: "Lockout",
      jobNumber: 1042,
      pay,
      ...parts,
    }) as ListedLedgerEntry;
  const cash = entry(
    { paidTo: "tech", paymentMethod: "cash", paidCents: 15000, techShareCents: 5250 },
    -9750,
  );
  const card = entry(
    { paidTo: "business", paymentMethod: "card", paidCents: 15000, techShareCents: 5250 },
    5250,
  );
  const zone = { locale: "en-US", timeZone: ZONE };
  const words = (one: ListedLedgerEntry, look: WhyLook) => {
    const { title, detail, amount } = whyLine(one, zone, look);
    return [title, detail, amount];
  };

  it("Given the owner reads, then the tech is named", () => {
    const look = { techFirst: "Mike", balance: "you_owe" } as const;
    expect(words(cash, look)).toEqual(["Lockout, cash", "Mike took $150, keeps $52.50", "$97.50"]);
    expect(words(card, look)).toEqual([
      "Lockout, paid to you",
      "You took $150, Mike keeps $52.50",
      "−$52.50",
    ]);
  });

  it("Given a line, then its day tells it from another of the same kind", () => {
    expect(whyLine(cash, zone, { techFirst: "Mike" }).day).toBe("Dec 20");
  });

  it("Given the tech reads their own, then it says you", () => {
    const look = { techFirst: null, balance: "you_owe" } as const;
    expect(words(cash, look)).toEqual(["Lockout, cash", "You took $150, keep $52.50", "$97.50"]);
    expect(words(card, look)).toEqual([
      "Lockout, paid to the business",
      "The business got $150",
      "−$52.50",
    ]);
  });

  it("Given a correction, or money that doesn't say it plainly, then the words of before stay", () => {
    const fixed = entry(null, 500, { kind: "correction" });
    expect(words(fixed, { techFirst: "Mike" })[0]).toBe("Amount corrected");
    expect(words(entry(null, -500), { techFirst: null })[0]).toBe("Lockout #1042");
  });
});

describe("settling", () => {
  it("Given two techs with one first name, then the sheet says which one", () => {
    const words = settleDialog({
      techName: "Mike Reyes",
      balanceCents: -100,
      shortName: "Mike R.",
    });
    expect([words.title, words.shortConfirm]).toEqual([
      "Mike R. owes you $1.00",
      "Mike R. paid me",
    ]);
  });

  it("Given lines that don't add up to the amount, then they don't show as its reason", () => {
    const lines = [{ cents: -9750 }, { cents: 5250 }] as ListedLedgerEntry[];
    expect(explains({ lines, showMore: false }, -4500)).toBe(true);
    expect(explains({ lines, showMore: false }, -9750)).toBe(false);
    expect(explains({ lines, showMore: true }, -9750)).toBe(true);
    expect(explains({ lines, showMore: false }, undefined)).toBe(true);
  });

  it("Given the sheet, then its title has the amount and the button is short", () => {
    const owes = settleDialog({ techName: "Mike Reyes", balanceCents: -83475 });
    expect([owes.title, owes.shortConfirm]).toEqual(["Mike owes you $834.75", "Mike paid me"]);
    const owed = settleDialog({ techName: "Chris Lane", balanceCents: 17600 });
    expect([owed.title, owed.shortConfirm]).toEqual(["You owe Chris $176.00", "I paid Chris"]);
  });
});

describe("the ways back", () => {
  it("Given My month is a tab, then it has no row under it", () => {
    expect(lookBackRows({}).map((row) => row.id)).toEqual(["my-month", "history", "settle-ups"]);
    expect(lookBackRows({}, true).map((row) => row.id)).toEqual(["history", "settle-ups"]);
  });
});

describe("an owner who works alone (B1018)", () => {
  const now = new Date("2026-12-22T18:00:00Z");
  const look = { timeZone: ZONE, now };
  const paid = { todayCents: 38500, monthCents: 120050, lately: [] };
  const list = {
    counts: { all: 1, techs: 0, customers: 1 },
    totals: { techsOweCents: 0, youOweCents: 0, customersOweCents: 18000 },
    groups: [
      {
        kind: "customers",
        jobCount: 1,
        jobs: [{ closedAt: "2026-12-22T15:00:00Z", invoice: null }],
      },
    ],
  } as unknown as JobsToSettle;

  it("Given a job not paid, then the bar says since when and never a settle-up day, over paid today, not paid and this month", () => {
    expect(aloneBar(list, paid, look)).toEqual({
      title: "Customers owe you $180.00",
      line: "1 job from today",
      numbers: [
        { label: "Paid today", value: "$385" },
        { label: "Not paid", value: "$180" },
        { label: "This month", value: "$1,200.50" },
      ],
    });
  });

  it("Given nothing is read yet, then the bar says neither that someone owes nor that everyone paid", () => {
    expect(aloneBar(undefined, undefined, look)).toEqual({
      title: "What customers paid and owe",
      line: undefined,
      numbers: [],
    });
  });
});
