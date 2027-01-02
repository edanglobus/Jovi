// Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices (B1010): the close form on the phone.
import type { ClosePreview } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  type CloseForm,
  canGoOn,
  closeBody,
  customerEach,
  customerPays,
  emptyCloseForm,
  isPartTyped,
  noPart,
  pickNotPaid,
  priceMissing,
} from "./close-form";
import { customerCard, splitCard } from "./close-preview";
import { closedLines } from "./close-send";
import { notPaidHint } from "./not-paid";

const businessId = "0193b6a0-7c00-7000-8000-0000000000b1";
const deadbolt = {
  name: "Deadbolt",
  eachCents: 4000,
  customerEachCents: 7500,
  count: 1,
  paidBy: "tech" as const,
};
const form = (parts: Partial<CloseForm> = {}): CloseForm => ({
  ...emptyCloseForm(),
  amountText: "135",
  amountTyped: true,
  feeText: "49",
  taxText: "6.63",
  parts: [deadbolt],
  paymentMethod: "card",
  paidTo: "business",
  ...parts,
});
const lucy = { jobName: "House lockout", customerName: "Lucy Hale" };
const said = (lines: readonly { label: string; amount: string }[] | null) =>
  lines?.map(({ label, amount }) => `${label} ${amount}`);

describe("Given $135, a $49 fee and a $75 part that cost $40", () => {
  it("then the page says each line, the tax and what Lucy pays", () => {
    expect(said(customerCard(form(), lucy))).toEqual([
      "House lockout $135.00",
      "Service fee $49.00",
      "Deadbolt $75.00",
      "Tax 6.63% $17.17",
      "Lucy pays $276.17",
    ]);
    expect(customerPays(form())).toBe(27617);
  });

  it("then the amount sent is $259.00, with the fee and the part's two prices", () => {
    expect(closeBody(businessId, { kind: "done", form: form() }, false, null)).toMatchObject({
      amountCents: 25900,
      serviceFeeCents: 4900,
      parts: [{ costCents: 4000, customerCents: 7500, paidBy: "tech" }],
    });
  });

  it("then the cost is nowhere in what Lucy pays", () => {
    expect(JSON.stringify(customerCard(form(), lucy))).not.toContain("40.00");
  });
});

describe("Given no fee and no customer price", () => {
  const plain = form({ feeText: "", parts: [{ ...deadbolt, customerEachCents: undefined }] });

  it("then there is no card of lines and the body has no new keys", () => {
    const body = closeBody(businessId, { kind: "done", form: plain }, false, null);
    expect(customerCard(plain, lucy)).toBeNull();
    expect(JSON.stringify(body)).not.toMatch(/serviceFeeCents|customerCents/);
  });
});

describe("Given the job is not paid yet", () => {
  it("Given a fee and no price, then it asks for the price and can't close; with one it can", () => {
    const later = pickNotPaid(form({ amountText: "", parts: [] }), true);
    expect(priceMissing(later)).toBe(true);
    expect(canGoOn(later)).toBe(false);
    expect(canGoOn({ ...later, amountText: "135" })).toBe(true);
    expect(notPaidHint(later, { kind: "mine" })).toBe(
      "Your part is counted when it's marked paid.",
    );
  });

  it("Given a price and a fee, then both are the amount", () => {
    const later = pickNotPaid(form({ parts: [] }), true);
    expect(closeBody(businessId, { kind: "done", form: later }, false, null)).toMatchObject({
      amountCents: 18400,
      serviceFeeCents: 4900,
    });
  });

  it("Given nothing typed, then it can close with no amount", () => {
    const later = pickNotPaid(form({ amountText: "", feeText: "", parts: [] }), true);
    expect(canGoOn(later)).toBe(true);
    expect(closeBody(businessId, { kind: "done", form: later }, false, null)).not.toHaveProperty(
      "amountCents",
    );
  });
});

describe("Given the price the customer pays for a part", () => {
  it("then empty is fine, a price is cents, and 0 or letters are not a price", () => {
    const typed = (customerPrice: string) => customerEach({ ...noPart(), customerPrice });
    expect(typed("")).toBeUndefined();
    expect(typed("75")).toBe(7500);
    expect(typed("0")).toBeNull();
    expect(typed("abc")).toBeNull();
    expect(isPartTyped({ ...noPart(), customerPrice: "75" })).toBe(true);
  });
});

describe("Given the customer's card shows", () => {
  const preview = {
    amountCents: 25900,
    taxBasisPoints: 663,
    taxCents: 1717,
    totalCents: 27617,
    partsCents: 4000,
    techPartsCents: 4000,
    businessPartsCents: 0,
    techPercent: 35,
    techCutCents: 7665,
    techShareCents: 11665,
    businessShareCents: 14235,
    balanceChangeCents: 11665,
    paidTo: "business",
  } as unknown as ClosePreview;

  it("then the split under it says neither the tax nor the total again", () => {
    const keys = (hasCard: boolean) => {
      const card = splitCard({ kind: "ready", preview }, null, hasCard);
      return card.kind === "split" ? card.lines.map(({ key }) => key) : [];
    };
    expect(keys(false)).toEqual(expect.arrayContaining(["tax", "total"]));
    expect(keys(true)).toEqual(keys(false).filter((key) => key !== "tax" && key !== "total"));
  });
});

it("Given the job is closed, then the lines the customer paid show from the answer", () => {
  const lines = closedLines({
    kind: "no_split",
    paid: {
      amountCents: 25900,
      taxBasisPoints: 663,
      taxCents: 1717,
      customerLines: {
        jobCents: 13500,
        serviceFeeCents: 4900,
        parts: [{ name: "Deadbolt", quantity: 2, customerCents: 7500 }],
      },
    },
  } as unknown as Parameters<typeof closedLines>[0]);
  const words = JSON.stringify(lines);
  for (const word of ["Service fee", "$49.00", "Deadbolt x2", "$75.00", "Tax 6.63%"])
    expect(words).toContain(word);
});
