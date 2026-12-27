// Spec: agent-os/specs/2026-12-18-2300-web-owner-correction (B240, Web). The job drawer's
// correction words and rules in node; the split itself comes from the API's preview.
import type { CorrectionPreview, JobListItem } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import * as shared from "../ui";
import { readCorrectionPreview, saveCorrection } from "./api";
import {
  canSaveCorrection,
  changeLines,
  correctionCents,
  correctionErrorText,
  missingForCorrection,
  moneyCard,
  showsCorrection,
} from "./correction";

const CHICAGO = "America/Chicago";

const job = (parts: Partial<JobListItem> = {}): JobListItem => ({
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  number: 1043,
  status: "done",
  urgent: false,
  jobType: { name: "Water heater repair", icon: "wrench" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  customerName: "John Reed",
  address: "1 Main St",
  techId: "0193b6a0-7c00-7000-8000-0000000000a2",
  techName: "Dani",
  start: "2026-12-12T16:00:00.000Z",
  closedAt: "2026-12-12T18:30:00.000Z",
  amountCents: 42000,
  paymentMethod: "cash",
  unpaidInvoice: null,
  ...parts,
});

/** The design's job: $420 cash, $60 parts, 35%; corrected to $380. */
const preview = (after: CorrectionPreview["after"] = null): CorrectionPreview => ({
  techPercent: 35,
  partsCents: 6000,
  paidTo: "tech",
  now: {
    amountCents: 42000,
    techShareCents: 12600,
    businessShareCents: 29400,
    businessKeepsCents: 23400,
  },
  after,
});
const REASON = "Customer paid for a second lock";
const AFTER = {
  amountCents: 38000,
  techShareCents: 11200,
  businessShareCents: 26800,
  businessKeepsCents: 20800,
};

describe("job drawer correction", () => {
  it("Given a done job and the owner holds job.change_amount_after_close, when its drawer opens, then the Money card shows Closed <date> by <tech> · <method>, Customer paid, Parts, Tech share <percent>% and <tech> gets", () => {
    expect(showsCorrection(job(), ["job.view_all", "job.change_amount_after_close"])).toBe(true);
    expect(moneyCard(job(), preview(), CHICAGO)).toEqual({
      closed: "Closed Dec 12, 12:30 PM by Dani · Cash",
      lines: [
        { kind: "paid", label: "Customer paid", value: "$420.00" },
        { kind: "parts", label: "Parts", value: "$60.00" },
        { kind: "share", label: "Tech share", value: "35%" },
        { kind: "techGets", label: "Dani gets", value: "$126.00" },
      ],
    });
  });

  it("Given a job not done, or an owner without job.change_amount_after_close, when the drawer opens, then no Money card, correction or Save correction shows", () => {
    expect(showsCorrection(job({ status: "arrived" }), ["job.change_amount_after_close"])).toBe(
      false,
    );
    expect(showsCorrection(job({ status: "canceled" }), ["job.change_amount_after_close"])).toBe(
      false,
    );
    expect(showsCorrection(job(), ["job.view_all"])).toBe(false);
  });

  it('Given a typed amount like "$380.00", "380" or "1,250.5", when read, then it is whole cents; text that is not money, or more than 2 decimals, is not valid', () => {
    expect(correctionCents("$380.00")).toBe(38000);
    expect(correctionCents("380")).toBe(38000);
    expect(correctionCents("1,250.5")).toBe(125050);
    expect(correctionCents(" 0 ")).toBe(0);
    expect(correctionCents("")).toBeNull();
    expect(correctionCents("ten")).toBeNull();
    expect(correctionCents("12.345")).toBeNull();
    expect(correctionCents("-5")).toBeNull();
    // Above the largest close amount (MAX_CLOSE_CENTS) is a typo.
    expect(correctionCents("100000.01")).toBeNull();
  });

  it('Given a new amount, when the preview answers, then the lines read "<tech> gets $126.00 → $112.00" and "Business keeps $234.00 → $208.00"', () => {
    expect(changeLines(job(), preview(AFTER))).toEqual([
      { label: "Dani gets", change: "$126.00 → $112.00" },
      { label: "Business keeps", change: "$234.00 → $208.00" },
    ]);
    expect(changeLines(job(), preview())).toEqual([]);
    expect(changeLines(job({ techId: null, techName: null }), preview(AFTER))[0]?.label).toBe(
      "Tech gets",
    );
  });

  it("Given no amount, an invalid amount, or the saved amount, when the drawer shows, then Save correction is off", () => {
    expect(canSaveCorrection("", preview(), REASON)).toBe(false);
    expect(canSaveCorrection("ten", preview(), REASON)).toBe(false);
    expect(canSaveCorrection("420", preview(), REASON)).toBe(false);
    expect(canSaveCorrection("380", undefined, REASON)).toBe(false);
    expect(canSaveCorrection("380", preview(AFTER), REASON)).toBe(true);
  });

  // Spec: agent-os/specs/2026-12-19-0026-correction-reason (B259)
  it("Given a valid new amount and a blank reason, when the card shows, then Save correction is off; with a reason typed it is on", () => {
    expect(canSaveCorrection("380", preview(AFTER), "")).toBe(false);
    expect(canSaveCorrection("380", preview(AFTER), "   ")).toBe(false);
    expect(canSaveCorrection("380", preview(AFTER), REASON)).toBe(true);
  });

  it("Given a save answered 409 illegal_status_change or 404, when shown, then the drawer says the job can't be corrected now", () => {
    expect(correctionErrorText("illegal_status_change")).toBe("This job can't be corrected now.");
    expect(correctionErrorText("not_found")).toBe("This job can't be corrected now.");
    expect(correctionErrorText("permission_denied")).toBe("This job can't be corrected now.");
    expect(correctionErrorText("internal_error")).toBe("The correction didn't save. Try again.");
    for (const noAnswer of ["service_unavailable", null]) {
      expect(correctionErrorText(noAnswer)).toBe(
        "We can't tell if this worked. Check your connection and try again.",
      );
    }
  });
});

// Spec: agent-os/specs/2026-12-20-1926-web-fix-request-accept-pay (B241, Jobs drawer unchanged).
describe("job drawer correction pieces moved down", () => {
  it('Given the jobs feature, when its correction amount, "before → after" words, preview and save calls are compared with `features/ui`, then they are the same functions (B240 tests stay green)', () => {
    const ours = { correctionCents, correctionErrorText, readCorrectionPreview, saveCorrection };

    const theirs = {
      correctionCents: shared.correctionCents,
      correctionErrorText: shared.correctionErrorText,
      readCorrectionPreview: shared.readCorrectionPreview,
      saveCorrection: shared.saveCorrection,
    };

    for (const name of Object.keys(ours) as (keyof typeof ours)[]) {
      expect(theirs[name], name).toBeTypeOf("function");
      expect(ours[name], name).toBe(theirs[name]);
    }
    expect(shared.changeText(12600, 11200)).toBe(changeLines(job(), preview(AFTER))[0]?.change);
  });
});

// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 14
describe("missingForCorrection", () => {
  it("Given nothing changed, then it asks for a change; given one with no reason, for the reason; then for nothing", () => {
    const missing = (text: string, reason: string) =>
      missingForCorrection(text, null, preview(), reason);

    expect([
      missing("", ""),
      missing("420", "x"),
      missing("380", " "),
      missing("380", "x"),
    ]).toEqual(["change", "change", "reason", null]);
  });

  it("Given a wrong amount or no split yet, then it says nothing: the field and the card do", () => {
    expect(missingForCorrection("3x", null, preview(), "")).toBeNull();
    expect(missingForCorrection("", null, undefined, "")).toBeNull();
  });
});
