// Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices (B1011): the close form on the web.
import { closeBody } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  type CloseDraft,
  closeOf,
  customerCard,
  customerPays,
  EMPTY_PART,
  feeInvalid,
  partEach,
  partsRow,
  partWaits,
  priceMissing,
  START_CLOSE,
} from "./close";

const businessId = "0193b6a0-7c00-7000-8000-0000000000b1";
const deadbolt = {
  name: "Deadbolt",
  eachCents: 4000,
  customerEachCents: 7500,
  count: 1,
  paidBy: "tech" as const,
};
const draft = (parts: Partial<CloseDraft> = {}): CloseDraft => ({
  ...START_CLOSE,
  amount: "135.00",
  fee: "49",
  tax: "6.63%",
  parts: [deadbolt],
  paymentMethod: "card",
  paidTo: "business",
  ...parts,
});
const lucy = { jobName: "House lockout", customerName: "Lucy Hale" };
const said = (form: CloseDraft) =>
  customerCard(form, lucy)?.map(({ label, value }) => `${label} ${value}`) ?? null;
const sent = (form: CloseDraft) => {
  const close = closeOf(businessId, form, null);
  return close && closeBody(close, false);
};

describe("Given $135, a $49 fee and a $75 part that cost $40", () => {
  it("then the form says each line, the tax and what Lucy pays, and never the cost", () => {
    expect(said(draft())).toEqual([
      "House lockout $135.00",
      "Service fee $49.00",
      "Deadbolt $75.00",
      "Tax 6.63% $17.17",
      "Lucy pays $276.17",
    ]);
    expect(customerPays(draft())).toBe(27617);
  });

  it("then the amount sent is $259.00, with the fee and both prices", () => {
    expect(sent(draft())).toMatchObject({
      amountCents: 25900,
      serviceFeeCents: 4900,
      parts: [{ costCents: 4000, customerCents: 7500 }],
    });
  });

  it("then the parts row and the part's line say the price and the cost", () => {
    expect(partsRow([deadbolt], "Mike").line).toBe("1 part, $75.00. Cost $40.00");
    expect(partEach(deadbolt, "Mike")).toBe("$75.00 each. Cost $40.00, Mike paid");
  });
});

it("Given no fee and no customer price, then no lines show and the body has no new keys", () => {
  const plain = draft({ fee: "", parts: [{ ...deadbolt, customerEachCents: undefined }] });
  expect(said(plain)).toBeNull();
  expect(JSON.stringify(sent(plain))).not.toMatch(/serviceFeeCents|customerCents/);
  expect(partEach({ ...deadbolt, customerEachCents: undefined }, "Mike")).toBe(
    "$40.00 each, Mike paid",
  );
});

it("Given a fee that can't be read, then it says so and nothing can be sent", () => {
  const broken = draft({ fee: "4x" });
  expect(feeInvalid(broken)).toBe(true);
  expect(sent(broken)).toBeNull();
  expect(customerPays(broken)).toBeNull();
});

it("Given not paid with a fee and no price, then it can't close before the price is there; with neither it can", () => {
  const later = draft({ notPaid: true, paymentMethod: null, amount: "", parts: [] });
  expect(sent(later)).toBeNull();
  expect(priceMissing(later)).toBe(true);
  expect(sent({ ...later, amount: "135" })).toMatchObject({
    amountCents: 18400,
    serviceFeeCents: 4900,
  });
  expect(sent({ ...later, fee: "" })).not.toHaveProperty("amountCents");
});

it("Given only the customer's price of a part is typed, then the close waits for it", () => {
  expect(partWaits(draft({ part: { ...EMPTY_PART, customerPrice: "75" } }))).toBe(true);
});
