// Spec: agent-os/specs/2026-12-28-1400-servlex-look ("Money and Insights on the phone", B912): what the new
// Money says. How its screens look is checked beside the approved pictures.
import type { JobsToSettle, ListedBalance, ListedLedgerEntry } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import { unpaidRow } from "./jobs-to-settle";
import { explains } from "./ledger-lines";
import { type WhyLook, whyLine } from "./lines";
import { lookBackRows } from "./look-back";
import { owesGroups } from "./owner-balances";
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
  it("Given balances, then each side has its sum and its techs, the largest first", () => {
    const { owed, owe, settled } = owesGroups(TEAM, LOOK);

    expect(owed.total).toBe("$834.75");
    expect(owed.rows).toEqual([
      {
        techId: id("e1"),
        name: "Mike Reyes",
        title: "Mike",
        line: "7 jobs",
        amount: "$834.75",
        settle: { label: "Settle", spoken: "Settle up with Mike Reyes" },
      },
    ]);
    expect(owe.total).toBe("$281.00");
    expect(owe.rows.map(({ title, line }) => [title, line])).toEqual([
      ["Chris", "2 jobs"],
      ["Dana", "1 job"],
    ]);
    expect(settled.map(({ title, line, settle }) => [title, line, settle])).toEqual([
      ["Leo", "Last settled Fri, Dec 18", null],
    ]);
  });

  it("Given two techs with one first name, then each has a letter more", () => {
    const { owed } = owesGroups(
      [balance("e1", "Mike Reyes", -100), balance("e2", "Mike Tan", -50)],
      LOOK,
    );
    expect(owed.rows.map(({ title }) => title)).toEqual(["Mike R.", "Mike T."]);
  });

  it("Given a person who may not settle, then no row has Settle", () => {
    const { owed, owe } = owesGroups(TEAM, { ...LOOK, actions: [] });
    expect([...owed.rows, ...owe.rows].every(({ settle }) => settle === null)).toBe(true);
  });
});

describe("customers who didn't pay", () => {
  const job = (parts: object) => ({
    closedAt: "2026-12-20T18:00:00.000Z",
    invoice: null,
    ...parts,
  });
  const list = (jobs: object[], jobCount = jobs.length) =>
    ({
      groups: [
        {
          kind: "customers",
          techId: null,
          techName: null,
          totalCents: 162550,
          jobCount,
          settledAt: null,
          jobs,
        },
      ],
    }) as unknown as JobsToSettle;
  const now = new Date("2026-12-29T18:00:00.000Z");

  it("Given some, then how many, their sum and how long the first one waits", () => {
    const invoiced = list([job({ invoice: { days: 19 } }), job({})], 4);
    expect(unpaidRow(invoiced, { timeZone: ZONE, now })).toEqual({
      title: "4 jobs",
      line: "The longest waits 19 days",
      amount: "$1,625.50",
    });
    expect(unpaidRow(list([job({})]), { timeZone: ZONE, now })?.line).toBe(
      "The longest waits 9 days",
    );
  });

  it("Given one closed today, or a zone not read yet, then no wait is said", () => {
    const today = list([job({ closedAt: "2026-12-29T15:00:00.000Z" })]);
    expect(unpaidRow(today, { timeZone: ZONE, now })?.line).toBeUndefined();
    expect(unpaidRow(list([job({})]), { timeZone: undefined, now })?.line).toBeUndefined();
  });

  it("Given none, or a list not read or refused, then there is no red group", () => {
    const look = { timeZone: ZONE, now };
    expect(unpaidRow({ groups: [] } as unknown as JobsToSettle, look)).toBeNull();
    expect(unpaidRow(undefined, look)).toBeNull();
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
    expect(words(entry(null, -500), { techFirst: null })[0]).toBe("Lockout · #1042");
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
      "Mike R. gives you $1.00",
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
    expect([owes.title, owes.shortConfirm]).toEqual(["Mike gives you $834.75", "Mike paid me"]);
    const owed = settleDialog({ techName: "Chris Lane", balanceCents: 17600 });
    expect([owed.title, owed.shortConfirm]).toEqual(["You give Chris $176.00", "I paid Chris"]);
  });
});

describe("the ways back", () => {
  it("Given My month is a tab, then it has no row under it", () => {
    expect(lookBackRows({}).map((row) => row.id)).toEqual(["my-month", "history", "settle-ups"]);
    expect(lookBackRows({}, true).map((row) => row.id)).toEqual(["history", "settle-ups"]);
  });
});
