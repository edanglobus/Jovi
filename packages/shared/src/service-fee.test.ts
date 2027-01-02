// Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices (B1008, B1010, B1011): the rules both apps share.
import { describe, expect, it } from "vitest";
import {
  addPart,
  chargedCents,
  closeBody,
  closedJobMoney,
  closeJob,
  customerLinesOf,
  type JobMoney,
  type JobPageT,
  jobPageTexts,
  needsOwnPrice,
  type PartDraft,
} from "./index";

const deadbolt: PartDraft = {
  name: "Deadbolt",
  eachCents: 4000,
  customerEachCents: 7500,
  count: 1,
  paidBy: "tech",
};
const extras = { serviceFeeCents: 4900, parts: [deadbolt] };

describe("Given what the customer pays", () => {
  it("Given $135 and a $49 fee and a $75 part, then the amount sent is $259, with the fee and both prices in it", () => {
    const amountCents = chargedCents(13500, extras);
    const body = closeBody(
      {
        businessId: "0193b6a0-7c00-7000-8000-0000000000b1",
        amountCents: amountCents ?? 0,
        ...extras,
        paymentMethod: "card",
        paidTo: "business",
      },
      false,
    );

    expect(body).toMatchObject({
      amountCents: 25900,
      serviceFeeCents: 4900,
      parts: [{ name: "Deadbolt", costCents: 4000, customerCents: 7500 }],
    });
    expect(closeJob.body.safeParse(body).success).toBe(true);
  });

  it("Given no fee and no customer price, then the body has neither key and there are no lines", () => {
    const plain = { ...deadbolt, customerEachCents: undefined };
    const body = closeBody(
      {
        businessId: "0193b6a0-7c00-7000-8000-0000000000b1",
        amountCents: 13500,
        serviceFeeCents: 0,
        parts: [plain],
        paymentMethod: null,
      },
      false,
    );

    expect(body).not.toHaveProperty("serviceFeeCents");
    expect(JSON.stringify(body)).not.toContain("customerCents");
    expect(customerLinesOf(13500, { serviceFeeCents: 0, parts: [plain] })).toBeNull();
    expect(chargedCents(13500, { serviceFeeCents: 0, parts: [plain] })).toBe(13500);
  });

  it("Given no price yet, then there is no amount; not paid with a fee or a part's price needs the price first", () => {
    const none = { serviceFeeCents: 0, parts: [] };
    const later = { amount: "", notPaid: true };
    expect(chargedCents(null, extras)).toBeNull();
    expect(needsOwnPrice(later, extras)).toBe(true);
    expect(needsOwnPrice(later, none)).toBe(false);
    expect(needsOwnPrice({ ...later, amount: "0" }, extras)).toBe(false);
  });

  it("Given 2 of a part, then its line has the price of both, and a line over the limit is refused", () => {
    const two = { ...deadbolt, count: 2 };
    expect(customerLinesOf(0, { serviceFeeCents: 0, parts: [two] })?.parts).toEqual([
      { name: "Deadbolt", quantity: 2, customerCents: 15000 },
    ]);
    expect(addPart([], { ...deadbolt, customerEachCents: 9_000_000, count: 999 })).toEqual([]);
  });
});

const t = ((key: keyof typeof jobPageTexts, params: Record<string, string | number> = {}) =>
  String(jobPageTexts[key]).replace(/\{(\w+)\}/g, (_, name) =>
    String(params[name]),
  )) as unknown as JobPageT;

const closed = (parts: Partial<JobMoney> = {}): JobMoney => ({
  amountCents: 25900,
  taxBasisPoints: 663,
  taxCents: 1717,
  paymentMethod: "card",
  paidTo: "business",
  techPercent: 35,
  businessPercent: 65,
  techName: "Mike Reyes",
  businessName: "Bright Home",
  customerLines: {
    jobCents: 13500,
    serviceFeeCents: 4900,
    parts: [{ name: "Deadbolt", quantity: 1, customerCents: 7500 }],
  },
  parts: [{ name: "Deadbolt", quantity: 1, costCents: 4000, customerCents: 7500, paidBy: "tech" }],
  partsAboveCostCents: 3500,
  partsByTechCents: 4000,
  partsByBusinessCents: 0,
  techCutCents: 7665,
  businessCutCents: 14235,
  receiptSentAt: null,
  ...parts,
});
const who = { jobName: "House lockout", customerName: "Lucy Hale" };
const said = (rows: { label: string; value: string }[] = []) =>
  rows.map(({ label, value }) => `${label} ${value}`);

describe("Given a closed job with a fee and a part price, when the owner opens its money", () => {
  it("then first the customer's lines, then the cost going back and the shares, and what the part made", () => {
    const shown = closedJobMoney(closed(), who, t);

    expect(said(shown?.paid)).toEqual([
      "House lockout $135.00",
      "Service fee $49.00",
      "Deadbolt $75.00",
      "Tax 6.63% $17.17",
      "Lucy paid, card $276.17",
    ]);
    expect(said(shown?.split)).toEqual([
      "Deadbolt cost, back to Mike -$40.00",
      "Mike's share (35%) $76.65",
      "Your share (65%), and the tax $159.52",
    ]);
    expect(shown?.note).toBe("Deadbolt sold for $35 more than it cost. That is split too.");
  });

  it("Given parts sold for less than they cost, then it says less", () => {
    const shown = closedJobMoney(closed({ partsAboveCostCents: -500 }), who, t);
    expect(shown?.note).toBe("Deadbolt sold for $5 less than it cost. That is split too.");
  });

  it("Given an owner's own job, then no share and nothing is split", () => {
    const own = closed({ techPercent: 0, techCutCents: 0, businessPercent: 100 });
    const shown = closedJobMoney(own, who, t);
    expect(said(shown?.split).join()).not.toContain("share");
    expect(shown?.note).toBe("Deadbolt sold for $35 more than it cost.");
  });

  it("Given no lines, or an API from before them, then there is nothing of it to show", () => {
    expect(closedJobMoney(closed({ customerLines: null }), who, t)).toBeNull();
    expect(closedJobMoney(closed({ customerLines: undefined }), who, t)).toBeNull();
  });
});
