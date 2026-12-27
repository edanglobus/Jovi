// Spec: agent-os/specs/2026-12-22-2307-estimate-screens (B334 part 1), "Shared rules".
// Assumed API (all from the package door):
// - form: { lines: { text, quantity, price }[], taxPercent, validDays, note }, all text
// - checkEstimateForm(form): { ok: true, body } | { ok: false, problems }, problems keyed
//   "lines.<form index>.text|quantity|price", "taxPercent", "validDays", "note"
// - estimateActions(estimate | null, { jobOpen, canDecide }): ("edit"|"send"|"resend"|"revise"|"decide")[]
import { describe, expect, it } from "vitest";
import { jobStatuses } from "./contract/jobs";
import {
  basisPointsOfText,
  checkEstimateForm,
  type Estimate,
  type EstimateStatus,
  estimateActions,
  estimateForm,
  estimateFormChanged,
  estimateLimits,
  isJobOpen,
  pricedAmountsChanged,
  taxPercentText,
} from "./index";

const saved = (status: EstimateStatus = "draft"): Estimate => ({
  id: "0193b6a0-7c00-7000-8000-000000000501",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  jobId: "0193b6a0-7c00-7000-8000-0000000000c1",
  number: 1007,
  version: 1,
  previousVersionId: null,
  status,
  lines: [{ text: "Rekey cylinder", quantity: 2, unitCents: 4500, totalCents: 9000 }],
  subtotalCents: 9000,
  taxBasisPoints: 825,
  taxCents: 743,
  totalCents: 9743,
  validDays: 30,
  note: "Old locks taken away.",
  createdAt: "2026-12-22T18:00:00.000Z",
  updatedAt: "2026-12-22T18:00:00.000Z",
  sentAt: null,
  validUntil: null,
  emailFailedAt: null,
  emailWaitsUntil: null,
  emailChanged: false,
  decidedAt: null,
  decidedHow: null,
  decidedBy: null,
});

const goodLine = { text: "Rekey cylinder", quantity: "2", price: "45" };
const goodForm = { lines: [goodLine], taxPercent: "8.25", validDays: "30", note: "" };

describe("estimate form rules", () => {
  it('Given "8.25", "8.25%", "0.07", "100", "" and " ", when basisPointsOfText reads them, then it gives 825, 825, 7, 10000, 0 and 0; "8.255", "101", "-1" and "abc" give undefined', () => {
    const texts = ["8.25", "8.25%", "0.07", "100", "", " ", "8.255", "101", "-1", "abc"];

    const read = texts.map((text) => basisPointsOfText(text));

    const none = undefined;
    expect(read).toEqual([825, 825, 7, 10_000, 0, 0, none, none, none, none]);
  });

  it('Given 825, 800 and 0, when taxPercentText shows them, then it reads "8.25%", "8%" and "0%"', () => {
    const points = [825, 800, 0];

    const shown = points.map((one) => taxPercentText(one));

    expect(shown).toEqual(["8.25%", "8%", "0%"]);
  });

  it('Given a form with "Rekey cylinder" 2 x "45", an empty line, tax "8.25", valid for "30" and a note, when it is checked, then the body has one line (quantity 2, unitCents 4500), taxBasisPoints 825, validDays 30 and the trimmed note', () => {
    const form = {
      lines: [goodLine, { text: "", quantity: "", price: "" }],
      taxPercent: "8.25",
      validDays: "30",
      note: "  Old locks taken away.  ",
    };

    const check = checkEstimateForm(form);

    expect(check).toEqual({
      ok: true,
      body: {
        lines: [{ text: "Rekey cylinder", quantity: 2, unitCents: 4500 }],
        taxBasisPoints: 825,
        validDays: 30,
        note: "Old locks taken away.",
      },
    });
  });

  // Spec: agent-os/specs/2026-12-27-1800-qa-round (B888)
  it("Given an item with a price and no quantity, when it is checked, then it is one of them", () => {
    const checked = checkEstimateForm({
      lines: [{ ...goodLine, quantity: " " }],
      taxPercent: "",
      validDays: "30",
      note: "",
    });

    expect(checked).toMatchObject({ ok: true, body: { lines: [{ quantity: 1 }] } });
  });

  it('Given a line with no text, a quantity of "0", "1000" or "1.5", an empty price or one above the limit, tax "101", valid for "0" or "366", or a note over 1000 characters, when it is checked, then the problem names that field and there is no body', () => {
    const line = (part: Partial<typeof goodLine>) => ({
      ...goodForm,
      lines: [{ ...goodLine, ...part }],
    });
    const tooDear = String(estimateLimits.maxCents / 100 + 1);
    const cases: [string, typeof goodForm][] = [
      ["lines.0.text", line({ text: "" })],
      ["lines.0.quantity", line({ quantity: "0" })],
      ["lines.0.quantity", line({ quantity: "1000" })],
      ["lines.0.quantity", line({ quantity: "1.5" })],
      ["lines.0.price", line({ price: "" })],
      ["lines.0.price", line({ price: tooDear })],
      ["taxPercent", { ...goodForm, taxPercent: "101" }],
      ["validDays", { ...goodForm, validDays: "0" }],
      ["validDays", { ...goodForm, validDays: "366" }],
      ["note", { ...goodForm, note: "a".repeat(1001) }],
    ];

    const checks = cases.map(([, form]) => checkEstimateForm(form));

    checks.forEach((check, i) => {
      expect(check.ok).toBe(false);
      expect(check).not.toHaveProperty("body");
      expect(Object.keys(check.ok ? {} : check.problems)).toEqual([cases[i]?.[0]]);
    });
  });

  it('Given a price of "12,50", when the form is checked, then the price is "invalid" and there is no body; "1,250.00" passes', () => {
    const priced = (price: string) => ({ ...goodForm, lines: [{ ...goodLine, price }] });

    const wrong = checkEstimateForm(priced("12,50"));
    const right = checkEstimateForm(priced("1,250.00"));

    expect(wrong).toEqual({ ok: false, problems: { "lines.0.price": "invalid" } });
    expect(right).toMatchObject({ ok: true, body: { lines: [{ unitCents: 125_000 }] } });
  });

  it("Given each job status, when isJobOpen is asked, then only done and canceled are closed", () => {
    const closed = jobStatuses.filter((status) => !isJobOpen(status));

    expect([...closed].sort()).toEqual(["canceled", "done"]);
  });

  it('Given a line priced "0", when the form is checked, then it passes', () => {
    const form = { ...goodForm, lines: [{ ...goodLine, price: "0" }] };

    const check = checkEstimateForm(form);

    expect(check).toMatchObject({ ok: true, body: { lines: [{ unitCents: 0 }] } });
  });

  it("Given a saved estimate turned into a form, when nothing is changed, then estimateFormChanged is false; one changed character makes it true", () => {
    const estimate = saved();
    const form = estimateForm(estimate);

    const same = estimateFormChanged(form, estimate);
    const changed = estimateFormChanged({ ...form, note: `${form.note}x` }, estimate);

    expect(same).toBe(false);
    expect(changed).toBe(true);
  });

  it("Given each status, an open or closed job and a person who may or may not decide, when estimateActions is asked, then it gives the actions of shape.md's table", () => {
    const table: [EstimateStatus | null, string[]][] = [
      [null, ["edit"]],
      ["draft", ["decide", "edit", "send"]],
      ["sent", ["decide", "revise"]],
      ["expired", ["decide", "revise"]],
      ["declined", ["revise"]],
      ["approved", []],
      ["replaced", []],
    ];
    const ask = (status: EstimateStatus | null, jobOpen: boolean, canDecide: boolean) =>
      [...estimateActions(status && saved(status), { jobOpen, canDecide })].sort();

    for (const [status, actions] of table) {
      expect([status, ask(status, true, true)]).toEqual([status, actions]);
      const without = actions.filter((one) => one !== "decide");
      expect([status, ask(status, true, false)]).toEqual([status, without]);
      expect([status, ask(status, false, true)]).toEqual([status, []]);
    }
  });

  // B532. Spec: agent-os/specs/2026-12-23-2155-estimate-email-failed
  it("Given an estimate with a mark, when estimateActions is asked, then a sent one on an open job gives resend too; no mark, a decided one or a closed job gives none", () => {
    const failed = { emailFailedAt: "2026-12-22T19:00:00.000Z" };
    const changed = { emailChanged: true };
    const ask = (status: EstimateStatus, marks: Partial<Estimate>, jobOpen = true) =>
      [...estimateActions({ ...saved(status), ...marks }, { jobOpen, canDecide: true })].sort();

    const marked = [failed, changed, { ...failed, ...changed }].map((marks) => ask("sent", marks));
    const others = [
      ask("sent", {}),
      ask("approved", failed),
      ask("declined", failed),
      ask("expired", changed),
      ask("replaced", changed),
      ask("sent", failed, false),
    ];

    expect(marked).toEqual(marked.map(() => ["decide", "resend", "revise"]));
    expect(others.filter((actions) => (actions as string[]).includes("resend"))).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-24-0350-saved-tax-rate (B487). The start rate is an optional last
// argument, in basis points: estimateForm(estimate, rate), estimateFormChanged(form, estimate, rate)
// and pricedAmountsChanged(form, saved, rate).
describe("a new estimate's start rate (B487)", () => {
  it("Given a start rate, when `estimateForm` makes a new form, then Tax is that rate as text; given a saved estimate, then its own rate wins, also 0", () => {
    const rates = [825, 0, undefined].map((rate) => estimateForm(null, rate).taxPercent);
    const own = [700, 0].map(
      (taxBasisPoints) => estimateForm({ ...saved(), taxBasisPoints }, 825).taxPercent,
    );

    expect(rates).toEqual(["8.25%", "0%", ""]);
    expect(own).toEqual(["7%", "0%"]);
  });

  it("Given a form as it started with a rate, when `estimateFormChanged` and `pricedAmountsChanged` are asked with that rate, then both are false; with another Tax typed, both are true", () => {
    const start = estimateForm(null, 825);
    const typed = { ...start, taxPercent: "5" };
    const asked = (form: typeof start) => [
      estimateFormChanged(form, null, 825),
      pricedAmountsChanged(form, null, 825),
    ];

    const answers = [asked(start), asked(typed)];

    expect(answers).toEqual([
      [false, false],
      [true, true],
    ]);
  });
});
