// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B898)
import { describe, expect, it } from "vitest";
import { splitClose } from "../../ledger";
import { offerOf } from "./offer-money";
import type { OfferMoney, OfferRead } from "./ports";

const money = (own: Partial<OfferMoney> = {}): OfferMoney => ({
  priceCents: 15_000,
  partsCents: 0,
  taxBasisPoints: null,
  jobPercent: null,
  jobTypePercent: null,
  techPercent: 60,
  businessPercent: 40,
  techOwns: false,
  techSharesTax: false,
  usual: null,
  ...own,
});
const says = (saved: OfferMoney | null) => {
  const { priceCents, keepPercent, keepCents, usualKeep } = offerOf({
    jobId: "job",
    money: saved,
  } as unknown as OfferRead);
  return { priceCents, keepPercent, keepCents, usualKeep };
};

describe("what an offer says about the money", () => {
  it('Given an offer with a price, then it says what the tech keeps "of $150"', () => {
    expect(says(money())).toEqual({
      priceCents: 15_000,
      keepPercent: 60,
      keepCents: 9000,
      usualKeep: null,
    });
  });

  it("Given an odd price, parts and a shared tax, then the tech keeps what the close would give them", () => {
    const own = money({
      priceCents: 10_001,
      partsCents: 1999,
      jobPercent: 45,
      taxBasisPoints: 825,
      techSharesTax: true,
    });
    const closed = splitClose(
      {
        amountCents: 10_001,
        parts: [{ name: "Lock", quantity: 1, costCents: 1999 as never, paidBy: "business" }],
        paymentMethod: "cash",
        taxBasisPoints: 825,
      },
      own,
    );

    expect(closed.ok && closed.value.techShareCents).toBe(says(own).keepCents);
  });

  it("Given no price yet, then it says the tech's percent and what this job type usually leaves, opened to the next $5", () => {
    const usual = { fromCents: 12_345, toCents: 18_000 };

    expect(says(money({ priceCents: null, usual }))).toEqual({
      priceCents: null,
      keepPercent: 60,
      keepCents: null,
      usualKeep: { fromCents: 7000, toCents: 11_000 },
    });
  });

  it("Given no price and not enough past jobs, then no range", () => {
    expect(says(money({ priceCents: null }))).toEqual({
      priceCents: null,
      keepPercent: 60,
      keepCents: null,
      usualKeep: null,
    });
  });

  it("Given an owner's own job, then all of it is theirs", () => {
    expect(says(money({ techOwns: true, jobPercent: 45 }))).toMatchObject({
      keepPercent: 100,
      keepCents: 15_000,
    });
  });

  it("Given an offer that was answered, then it says nothing about the money", () => {
    expect(says(null)).toEqual({
      priceCents: null,
      keepPercent: null,
      keepCents: null,
      usualKeep: null,
    });
  });
});
