// Spec: agent-os/specs/2027-01-02-0800-built-app-review (B1018)
import { describe, expect, it, vi } from "vitest";
import type { JobListItem } from "./contract/jobs";
import type { JobsToSettle } from "./contract/ledger";
import { createTranslator } from "./i18n/translator";
import {
  aloneTitle,
  hasNobodyToSettle,
  moneyAloneTexts,
  oweLine,
  paidJobs,
  paidRow,
  readMoneyPaid,
  worksAlone,
} from "./money-alone";

const t = createTranslator({ locale: "en-US", texts: moneyAloneTexts });
const look = { timeZone: "America/New_York", now: new Date("2027-01-02T20:00:00Z"), t };
const job = (id: string, change: Partial<JobListItem> = {}) =>
  ({
    id,
    status: "done",
    customerName: "Alice Wong",
    jobType: { name: "Rekey", icon: "key" },
    closedAt: "2027-01-02T15:00:00Z",
    amountCents: 24000,
    taxCents: 0,
    paymentMethod: "card",
    unpaidInvoice: null,
    notPaid: null,
    ...change,
  }) as JobListItem;
const owes = (closedAt: string[], jobCount = closedAt.length) =>
  ({
    groups: [
      {
        kind: "customers",
        jobs: closedAt.map((at) => ({ closedAt: at, invoice: null })),
        jobCount,
      },
    ],
  }) as unknown as JobsToSettle;

describe("who works alone", () => {
  it("is the only one who takes jobs, with no open money of a tech who left", () => {
    const me = [{ id: "me" }];
    expect(worksAlone(me, "me")).toBe(true);
    expect(worksAlone([], "me")).toBe(false);
    expect(worksAlone([...me, { id: "dani" }], "me")).toBe(false);
    expect(worksAlone([{ id: "dani" }], "me")).toBe(false);
    const left = (balanceCents: number) => [{ techId: "dani", balanceCents }];
    expect(hasNobodyToSettle(me, left(0), "me")).toBe(true);
    expect(hasNobodyToSettle(me, left(-500), "me")).toBe(false);
    expect(hasNobodyToSettle(me, [{ techId: "me", balanceCents: 500 }], "me")).toBe(true);
  });
});

describe("what customers paid", () => {
  it("leaves out what is owed, free or from a file, and shows the last five", () => {
    const jobs = [
      job("old", { closedAt: "2026-12-20T15:00:00Z" }),
      job("new"),
      job("owed", { notPaid: { amountCents: 100, taxCents: 0, totalCents: 100 } }),
      job("free", { amountCents: 0 }),
      job("file", { imported: true }),
    ];
    expect(paidJobs(jobs).map(({ id }) => id)).toEqual(["new", "old"]);
    expect(paidJobs(["1", "2", "3", "4", "5", "6"].map((id) => job(id)))).toHaveLength(5);
  });

  it("says the work, how and when, with tax in the amount", () => {
    expect(paidRow(job("1", { taxCents: 500 }), look)).toEqual({
      id: "1",
      title: "Alice Wong",
      line: "Rekey, card, today",
      cents: 24500,
    });
    const other = job("2", {
      customerName: null,
      paymentMethod: "zelle",
      closedAt: "2027-01-01T15:00:00Z",
    });
    expect(paidRow(other, look)).toMatchObject({ title: "Rekey", line: "Zelle, yesterday" });
  });

  it("says how many owe and since when", () => {
    expect(oweLine(undefined, look)).toBeNull();
    expect(oweLine(owes(["2027-01-02T15:00:00Z"]), look)).toBe("1 job from today");
    const many = owes(["2026-12-20T15:00:00Z", "2027-01-02T15:00:00Z"], 3);
    expect(oweLine(many, look)).toBe("3 jobs, the oldest from 13 days ago");
  });

  it("says what is owed, that everyone has paid, and neither before it is read", () => {
    const title = (list: Parameters<typeof aloneTitle>[0]) =>
      aloneTitle(list, { ...look, money: (cents) => `$${cents}` });
    const owed = owes(["2027-01-02T15:00:00Z"]);
    expect(title({ ...owed, totals: { ...owed.totals, customersOweCents: 180 } })).toEqual({
      title: "Customers owe you $180",
      line: "1 job from today",
    });
    const nobody = { ...owes([]), totals: { ...owed.totals, customersOweCents: 0 } };
    expect(title(nobody)).toEqual({ title: "Everyone has paid", line: null });
    const hidden = { ...owes([]), totals: { ...owed.totals, customersOweCents: null } };
    expect(title(hidden).title).toBe("What customers paid and owe");
    expect(title(undefined)).toEqual({ title: "What customers paid and owe", line: null });
  });

  it("asks for today and this month from the business's midnight", async () => {
    const call = vi.fn(async (_route: unknown, { body }: { body: { doneFrom?: string } }) => ({
      ok: true,
      value: body.doneFrom
        ? { totals: { paidCents: body.doneFrom === "2027-01-02T05:00:00.000Z" ? 1 : 2 } }
        : { items: [job("1")] },
    }));
    const read = await readMoneyPaid(call as never, { businessId: "b", ...look });
    expect(read).toMatchObject({ todayCents: 1, monthCents: 2, lately: [{ id: "1" }] });
    expect(call.mock.calls[1]?.[1].body.doneFrom).toBe("2027-01-01T05:00:00.000Z");
  });
});
