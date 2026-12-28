// Spec: agent-os/specs/2026-12-15-0715-web-money (Cards, Table, Tech drawer lines, Past settle-ups; B102)
// Plain logic in node: what the page shows for the API's numbers. The API decides every number.
import { type Balance, formatDate, type ListedLedgerEntry, type Settlement } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { historyRows, lineOf, moneyCards, techRows } from "./money";

const CHICAGO = "America/Chicago";
const A = "0193b6a0-7c00-7000-8000-00000000000a";
const dani = "0193b6a0-7c00-7000-8000-0000000000a1";
const mike = "0193b6a0-7c00-7000-8000-0000000000a2";
const carlos = "0193b6a0-7c00-7000-8000-0000000000a3";
const sara = "0193b6a0-7c00-7000-8000-0000000000a4";
const ann = "0193b6a0-7c00-7000-8000-0000000000a5";

const row = (techId: string, techName: string | null, balanceCents: number): Balance => ({
  techId,
  techName,
  balanceCents,
});

const settlement = (
  n: number,
  techId: string,
  amountCents: number,
  closedAt: string,
  entryCount = 3,
): Settlement => ({
  id: `0193b6a0-7c00-7000-8000-0000000000${(n + 16).toString(16).padStart(2, "0")}`,
  businessId: A,
  techId,
  amountCents,
  entryCount,
  closedAt,
  closedBy: null,
});

const week = [row(dani, "Dani", -41650), row(mike, "Mike", -18000), row(carlos, "Carlos", 6300)];

describe("money cards", () => {
  it('Given Dani -41650, Mike -18000 and Carlos 6300, when the cards show, then Owed to you reads "$596.50" "From Dani and Mike" and You owe reads "$63.00" "To Carlos"', () => {
    const cards = moneyCards(week);

    expect(cards.owedToYou).toEqual({ amount: "$596.50", detail: "From Dani and Mike" });
    expect(cards.youOwe).toEqual({ amount: "$63.00", detail: "To Carlos" });
  });

  it('Given three techs who owe, when the Owed to you card shows, then its detail reads "From 3 techs"', () => {
    const owing = [row(dani, "Dani", -100), row(mike, "Mike", -200), row(ann, "Ann", -300)];

    const cards = moneyCards(owing);

    expect(cards.owedToYou.detail).toBe("From 3 techs");
  });

  it('Given no tech on a side, when that card shows, then it reads "$0.00" with no detail line', () => {
    const cards = moneyCards([row(dani, "Dani", -41650)]);

    expect(cards.youOwe).toEqual({ amount: "$0.00", detail: null });
  });
});

describe("balance rows", () => {
  it("Given balances, when the table shows, then each tech has one row with name, status, balance and last settled, $0 techs included", () => {
    const rows = techRows([...week, row(sara, "Sara", 0)], [], CHICAGO);

    expect(rows).toHaveLength(4);
    expect(Object.keys(rows[0] ?? {}).sort()).toEqual(
      ["balance", "cents", "lastSettled", "name", "status", "techId"].sort(),
    );
  });

  it('Given Dani -41650, Carlos 6300 and Sara 0, when the rows show, then they read "Owes you" "+$416.50", "You owe" "−$63.00" and "Settled" "$0.00"', () => {
    const rows = techRows(
      [row(sara, "Sara", 0), row(carlos, "Carlos", 6300), row(dani, "Dani", -41650)],
      [],
      CHICAGO,
    );

    expect(rows.map(({ name, status, balance }) => ({ name, status, balance }))).toEqual([
      { name: "Dani", status: "Owes you", balance: "+$416.50" },
      { name: "Carlos", status: "You owe", balance: "−$63.00" },
      { name: "Sara", status: "Settled", balance: "$0.00" },
    ]);
  });

  it('Given a tech with no name, when the row shows, then it reads "Removed person"', () => {
    const rows = techRows([row(dani, null, -100)], [], CHICAGO);

    expect(rows[0]?.name).toBe("Removed person");
  });

  it('Given a tech whose newest settlement closed 2026-12-05 in America/Chicago, when the row shows, then Last settled reads "Dec 5, 2026"; with none it reads "—"', () => {
    const settlements = [
      settlement(1, dani, -100, "2026-11-28T15:00:00.000Z"),
      settlement(2, dani, -200, "2026-12-06T03:30:00.000Z"),
    ];

    const rows = techRows([row(dani, "Dani", -100), row(mike, "Mike", -50)], settlements, CHICAGO);

    expect(rows.find((one) => one.techId === dani)?.lastSettled).toBe("Dec 5, 2026");
    expect(rows.find((one) => one.techId === mike)?.lastSettled).toBe("—");
  });

  it("Given balances, when the table shows, then rows keep the `compareBalances` order", () => {
    const rows = techRows([row(sara, "Sara", 0), row(ann, "Ann", 6300), ...week], [], CHICAGO);

    expect(rows.map((one) => one.name)).toEqual(["Dani", "Mike", "Ann", "Carlos", "Sara"]);
  });
});

describe("tech lines", () => {
  const entry = (parts: Partial<ListedLedgerEntry>): ListedLedgerEntry => ({
    id: "0193b6a0-7c00-7000-8000-0000000000e1",
    techId: dani,
    jobId: null,
    kind: "job",
    cents: -12000,
    createdBy: null,
    reason: null,
    createdAt: "2026-12-05T18:00:00.000Z",
    jobTypeName: "Repair",
    jobNumber: null,
    pay: null,
    ...parts,
  });

  it("Given Dani's open lines, when the drawer shows them, then each line has the phone's title, date and signed amount (job type, \"Amount corrected\")", () => {
    const date = formatDate("2026-12-05T18:00:00.000Z", {
      locale: "en-US",
      timeZone: CHICAGO,
      show: "date",
    });

    const job = lineOf(entry({}), CHICAGO);
    const fix = lineOf(entry({ kind: "correction", cents: 500, jobTypeName: null }), CHICAGO);

    expect(job).toEqual({ title: "Repair", detail: date, amount: "−$120.00" });
    expect(fix).toEqual({ title: "Amount corrected", detail: date, amount: "+$5.00" });
  });

  // Spec: agent-os/specs/2026-12-27-2200-money-pages
  it("Given a job with its money, then the line names the job's number and says what was paid and what the tech keeps", () => {
    const cash = entry({
      jobNumber: 42,
      cents: -9100,
      pay: { paidTo: "tech", paymentMethod: "cash", paidCents: 14000, techShareCents: 4900 },
    });
    const card = entry({
      jobNumber: 43,
      cents: 5250,
      pay: { paidTo: "business", paymentMethod: "card", paidCents: 15000, techShareCents: 5250 },
    });

    expect([cash, card].map((one) => lineOf(one, CHICAGO, -3850))).toEqual([
      { title: "Repair · #42", detail: "They took $140 cash, keep $49", amount: "$91.00" },
      {
        title: "Repair · #43",
        detail: "You were paid $150, they keep $52.50",
        amount: "−$52.50",
      },
    ]);
  });
});

describe("settlement history rows", () => {
  it("Given settlements of both techs, when the history shows, then the 10 newest show, newest first", () => {
    const many = Array.from({ length: 7 }, (_, i) =>
      settlement(i, i % 2 === 0 ? dani : carlos, -100, `2026-12-0${i + 1}T18:00:00.000Z`),
    ).concat(
      Array.from({ length: 6 }, (_, i) =>
        settlement(i + 10, i % 2 === 0 ? dani : carlos, 100, `2026-11-0${i + 1}T18:00:00.000Z`),
      ),
    );

    const rows = historyRows(many, week, CHICAGO);

    expect(rows).toHaveLength(10);
    expect(rows[0]?.id).toBe(many[6]?.id);
    expect(rows[6]?.id).toBe(many[0]?.id);
  });

  it('Given a settlement of -41650 with 14 entries closed 2026-12-05, when its row shows, then it reads "Dani", "Closed Dec 5, 2026 · 14 lines" and "$416.50 received"; a settlement of 6300 reads "$63.00 paid"', () => {
    const rows = historyRows(
      [
        settlement(1, dani, -41650, "2026-12-05T18:00:00.000Z", 14),
        settlement(2, carlos, 6300, "2026-12-04T18:00:00.000Z", 2),
      ],
      week,
      CHICAGO,
    );

    expect(rows.map(({ name, closed, amount }) => ({ name, closed, amount }))).toEqual([
      { name: "Dani", closed: "Closed Dec 5, 2026 · 14 lines", amount: "$416.50 received" },
      { name: "Carlos", closed: "Closed Dec 4, 2026 · 2 lines", amount: "$63.00 paid" },
    ]);
  });
});
