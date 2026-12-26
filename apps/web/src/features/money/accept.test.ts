// Spec: agent-os/specs/2026-12-20-1926-web-fix-request-accept-pay (B241, Accept and pay). The
// questions drawer's answer: the reason sent, when Accept and pay is on and the error words, in
// node. The split itself comes from the API's preview. Assumed shape of `accept.ts`:
// - acceptReason(ask) -> the tech's note trimmed (cut to 299 characters + "…"), else the chip words
// - canAccept(text, preview | undefined) -> a valid amount that differs from the saved one
// - acceptErrorText(code | null) -> the failed save's words
import { type CorrectionPreview, type FixRequest, MAX_CORRECTION_REASON } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { acceptErrorText, acceptReason, canAccept, changeLines, nowLines } from "./accept";

const NOTE = "Customer paid $380 in the end, not $420.";

const ask = (over: Partial<FixRequest> = {}): FixRequest => ({
  id: "0193b6a0-7c00-7000-8000-000000000401",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  jobId: "0193b6a0-7c00-7000-8000-0000000000c1",
  jobNumber: 1043,
  jobTypeName: "Water heater repair",
  techId: "0193b6a0-7c00-7000-8000-0000000000a2",
  techName: "Dani",
  reason: "wrong_price",
  note: NOTE,
  createdAt: "2026-12-12T15:40:00.000Z",
  answeredAt: null,
  ...over,
});

/** Saved $420.00, Dani gets $126.00, business keeps $234.00. */
const preview: CorrectionPreview = {
  techPercent: 35,
  partsCents: 6000,
  paidTo: "tech",
  now: {
    amountCents: 42000,
    techShareCents: 12600,
    businessShareCents: 29400,
    businessKeepsCents: 23400,
  },
  after: null,
};

describe("accept and pay reason", () => {
  it('Given "$380.00" is typed, when Accept and pay is pressed, then the reason is "Customer paid $380 in the end, not $420."', () => {
    const one = ask({ note: `  ${NOTE} ` });

    const reason = acceptReason(one);

    expect(reason).toBe(NOTE);
  });

  it('Given an ask with no note and reason `wrong_price`, when accepted, then the reason sent is "Wrong price"', () => {
    const one = ask({ note: null });

    const reason = acceptReason(one);

    expect(reason).toBe("Wrong price");
  });

  it('Given a note of 500 characters, when accepted, then the reason sent is its first 299 characters, trimmed, then "…" (at most 300)', () => {
    const one = ask({ note: `${"x".repeat(298)} ${"y".repeat(201)}` });

    const reason = acceptReason(one);

    expect(reason).toBe(`${"x".repeat(298)}…`);
    expect(reason.length).toBeLessThanOrEqual(MAX_CORRECTION_REASON);
  });
});

describe("accept and pay button", () => {
  it("Given no amount, text that is not money, or the saved amount ($420.00), when the answer view shows, then Accept and pay is off", () => {
    const texts = ["", "ten", "$420.00", "380.005"];

    const on = texts.map((one) => canAccept(one, preview));

    expect(on).toEqual([false, false, false, false]);
    expect(canAccept("$380.00", preview)).toBe(true);
    expect(canAccept("$380.00", undefined)).toBe(false);
  });
});

describe("accept and pay errors", () => {
  it('Given a save answered 409 `illegal_status_change`, 404 or 403, when shown, then the view says "This job can\'t be corrected now"', () => {
    const codes = ["illegal_status_change", "not_found", "permission_denied"];

    const words = codes.map((one) => acceptErrorText(one));

    for (const one of words) expect(one).toContain("This job can't be corrected now");
  });

  it('Given a save answered 409 `parts_above_amount_not_confirmed`, when shown, then the view says "The parts cost more than this amount."', () => {
    const code = "parts_above_amount_not_confirmed";

    const words = acceptErrorText(code);

    expect(words).toBe("The parts cost more than this amount.");
  });
});

describe("accept and pay with tax on top (B719)", () => {
  const taxed = { ...preview.now, taxBasisPoints: 1_000, taxCents: 4_200, totalCents: 46_200 };

  it("Given a job closed with tax, then the price and the tax show over all the customer paid, and the business's side has the tax", () => {
    const after = { ...taxed, amountCents: 40_000, businessKeepsCents: 22_000, taxCents: 4_000 };
    const one = { ...preview, now: taxed, after };

    expect(nowLines(ask(), one)).toEqual([
      { label: "Price", value: "$420.00" },
      { label: "Tax 10%", value: "$42.00" },
      { label: "Customer paid now", value: "$462.00" },
      { label: "Dani gets now", value: "$126.00" },
    ]);
    expect(changeLines(ask(), one)[1]?.value).toBe("$276.00 → $260.00");
  });

  it("Given a job closed without tax, then the first line is what the customer paid", () => {
    expect(nowLines(ask(), preview)[0]).toEqual({ label: "Customer paid now", value: "$420.00" });
  });
});
