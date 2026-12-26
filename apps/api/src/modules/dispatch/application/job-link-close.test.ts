// B656: the money of a close on the page of a job's link: the check, asking again, and what goes to the
// database. Through the module's door, with a fake database that answers like dispatch.close_view_job_link
// and dispatch.close_job_link. The saved rows are in supabase/tests/job_link_close.sql, the whole way and
// two presses at once in job-link-page.repo.db.test.ts.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b656.md ("Part A")
import { type Cents, jobLinkCloseFormSchema } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createMemoryRateLimits } from "../../../platform/rate-limit";
import { splitClose } from "../../ledger";
import { createDispatchModule } from "../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const RAY = "0193b6a0-7c00-7000-8000-0000000000a1";
const TOKEN = "test-link";
const COOKIE = "test-browser";

/** What the owner can change while the tech looks at the check. */
interface Row {
  percent: number;
  techSharesTax: boolean;
  /** The rate the form starts with: the job's own, else the business's saved one. */
  startTax: number | null;
}
type Money = Record<string, unknown>;

/** An arrived job of Ray's, and the database behind its link. */
function setup(start: Partial<Row> = {}) {
  const row: Row = { percent: 50, techSharesTax: false, startTax: null, ...start };
  const saved: Money[] = [];
  const delivered: (number | undefined)[] = [];
  const view = (state: string, more: object) => ({
    state,
    business_id: BUSINESS,
    business: { name: "Bright Home Services", phone: "+15125550100" },
    logo_id: null,
    facts: null,
    job: null,
    money: null,
    was_taken: true,
    tries_left: null,
    ...more,
  });
  const arrived = () =>
    view("taken", {
      facts: {
        job_type: "Car key",
        city: "Austin",
        postal_code: "78702",
        starts_at: null,
        time_zone: "America/Chicago",
        duration_minutes: 60,
        tech_percent: row.percent,
        name: "Ray",
      },
      job: {
        status: "arrived",
        customer: { name: "Kevin Brooks", phone: "+15125550177" },
        address: "88 Elm St, Austin 78702",
        notes: null,
        fields: [],
        quoted_price_cents: null,
        tax_basis_points: row.startTax,
        start_tax_basis_points: row.startTax,
        share_changed: false,
      },
    });
  const done = (money: Money) =>
    view("done", {
      money: {
        closed_at: "2026-12-28T22:05:00.123456+00:00",
        amount_cents: money.amount_cents,
        tax_basis_points: money.tax_basis_points,
        tax_cents: money.tax_cents ?? 0,
        payment_method: money.payment_method,
        paid_to: money.paid_to,
        tech_parts_cents: 0,
        tech_percent: money.tech_percent,
        tech_share_cents: money.tech_share_cents,
        balance_change_cents: money.balance_change_cents,
        name: "Ray",
        time_zone: "America/Chicago",
      },
    });
  const db = createFakeDb((text, params) => {
    if (text.includes("close_view_job_link")) {
      const [first] = saved;
      if (first) return [{ answer: { ...done(first), close: null } }];
      const close = {
        outcome: "ready",
        tech_id: RAY,
        job_percent: row.percent,
        job_type_percent: null,
        tech_percent: 30,
        business_percent: 40,
        tax_basis_points: row.startTax,
        tech_owns: false,
        tech_shares_tax: row.techSharesTax,
      };
      return [{ answer: { ...arrived(), close } }];
    }
    if (text.includes("close_job_link")) {
      const sent = params?.[2];
      const money = (typeof sent === "string" ? JSON.parse(sent) : sent) as Money;
      saved.push(money);
      return [{ answer: done(money) }];
    }
    return [];
  });
  const { jobLinkPage } = createDispatchModule({
    db,
    outbox: { deliverDue: async (limit) => void delivered.push(limit) },
    rateLimits: createMemoryRateLimits(),
    publicApiUrl: "https://api.example.com",
  });
  return { page: jobLinkPage, row, saved, delivered };
}
type Page = ReturnType<typeof setup>["page"];

/** The form as typed: $150.00 in cash that the tech has. */
const typed = (change: Record<string, string> = {}) =>
  jobLinkCloseFormSchema.parse({
    amount: "150.00",
    method: "cash",
    paid_to: "tech",
    parts: "",
    tax: "",
    start_tax: "",
    ...change,
  });
type Form = ReturnType<typeof typed>;
/** The tax the form began with, not touched. */
const TAX = { tax: "8.25", start_tax: "825" };

/** The numbers the check page showed and sends back. */
async function seenAt(page: Page, form: Form) {
  const { check } = await page.checkClose(TOKEN, COOKIE, form);
  if (!check) throw new Error("no check to look at");
  return {
    seen_percent: check.percent,
    seen_total: check.totalCents,
    seen_keep: check.keepCents,
    seen_move: check.moveCents,
  };
}

describe("the money", () => {
  it("Given $150.00 in cash with the tech, $12.00 of their own parts and 50%, when they check, then they keep $81.00 and give $69.00", async () => {
    const { page, saved } = setup();

    const { view, check, ask } = await page.checkClose(TOKEN, COOKIE, typed({ parts: "12.00" }));

    expect(check).toMatchObject({
      percent: 50,
      totalCents: 15_000,
      taxCents: 0,
      partsCents: 1_200,
      leftCents: 13_800,
      cutCents: 6_900,
      keepCents: 8_100,
      moveCents: -6_900,
      needsConfirm: false,
    });
    expect(ask).toBeNull();
    expect(view.state).toBe("taken");
    expect(saved).toEqual([]);
  });

  it("Given the same with the money at the business, when it is closed, then the business owes them $81.00", async () => {
    const { page, saved } = setup();
    const form = typed({ parts: "12.00", paid_to: "business" });
    const seen = await seenAt(page, form);

    await page.close(TOKEN, COOKIE, form, seen, false);

    expect(saved).toEqual([
      {
        amount_cents: 15_000,
        parts: [{ name: "Parts", quantity: 1, cost_cents: 1_200, paid_by: "tech" }],
        payment_method: "cash",
        paid_to: "business",
        tech_percent: 50,
        tech_share_cents: 8_100,
        business_share_cents: 6_900,
        balance_change_cents: 8_100,
        tax_basis_points: null,
        tax_cents: null,
        tech_shares_tax: false,
      },
    ]);
  });

  it("Given $0.00 paid and no parts, when it is closed with a percent, then nobody owes anything, and there is still one ledger line, of $0.00", async () => {
    const { page, saved } = setup();
    const form = typed({ amount: "0" });
    const seen = await seenAt(page, form);

    await page.close(TOKEN, COOKIE, form, seen, false);

    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      amount_cents: 0,
      parts: [],
      tech_percent: 50,
      tech_share_cents: 0,
      business_share_cents: 0,
    });
    // -0 and 0 are one amount.
    expect(saved[0]?.balance_change_cents === 0).toBe(true);
  });

  it("Given $0.00 paid and $12.00 of own parts at 50%, when it is checked, then the split is the app's: they keep $6.00 and the business gives $6.00", async () => {
    const { page } = setup();

    const { check } = await page.checkClose(
      TOKEN,
      COOKIE,
      typed({ amount: "0.00", parts: "12.00" }),
    );

    expect(check).toMatchObject({ totalCents: 0, keepCents: 600, moveCents: 600 });
  });

  it.each([
    { amount: "10.01", percent: 50 },
    { amount: "9.99", percent: 33 },
    { amount: "1.01", percent: 45 },
  ])(
    "Given an odd cent, when it is split, then both sides sum to the amount, as in the app ($amount at $percent%)",
    async ({ amount, percent }) => {
      const { page } = setup({ percent });
      const form = typed({ amount });
      const inApp = splitClose(
        { amountCents: form.amount, parts: [], paymentMethod: "cash", paidTo: "tech" },
        {
          jobPercent: percent,
          jobTypePercent: null,
          techPercent: null,
          businessPercent: null,
          techOwns: false,
          techSharesTax: false,
        },
      );
      if (!inApp.ok) throw new Error(inApp.error);

      const { check } = await page.checkClose(TOKEN, COOKIE, form);

      expect(check).toMatchObject({
        keepCents: inApp.value.techShareCents,
        moveCents: inApp.value.balanceChangeCents,
      });
      expect(((check?.keepCents ?? 0) - (check?.moveCents ?? 0)) as Cents).toBe(form.amount);
    },
  );

  it("Given the business keeps the tax, when $150.00 plus 8.25% is with the tech, then they keep $81.00 and give $81.38", async () => {
    const { page } = setup({ startTax: 825 });

    const { check } = await page.checkClose(TOKEN, COOKIE, typed({ parts: "12.00", ...TAX }));

    expect(check).toMatchObject({
      totalCents: 16_238,
      taxCents: 1_238,
      partsCents: 1_200,
      leftCents: 13_800,
      cutCents: 6_900,
      keepCents: 8_100,
      moveCents: -8_138,
    });
  });

  it("Given the business splits the tax, when the same is checked, then they keep $87.19 and give $75.19", async () => {
    const { page } = setup({ startTax: 825, techSharesTax: true });

    const { check } = await page.checkClose(TOKEN, COOKIE, typed({ parts: "12.00", ...TAX }));

    expect(check).toMatchObject({
      totalCents: 16_238,
      taxCents: 1_238,
      leftCents: 15_038,
      cutCents: 7_519,
      keepCents: 8_719,
      moveCents: -7_519,
    });
  });

  // Which of the two rates it is, the database says (job_link_close.sql).
  it.each([
    { start: 825, form: TAX, rate: 825, cents: 1_238 },
    { start: null, form: {}, rate: null, cents: null },
    { start: 0, form: {}, rate: null, cents: null },
    // Sent by hand: the form has no Tax then.
    { start: null, form: { tax: "9", start_tax: "" }, rate: null, cents: null },
    { start: 0, form: { tax: "9", start_tax: "825" }, rate: null, cents: null },
  ])(
    "Given a job with its own rate, none but a saved one, or neither, when the form starts, then its tax is the job's, the saved one, or none; a job's own 0 beats the saved one ($start)",
    async ({ start, form: tax, rate, cents }) => {
      const { page, saved } = setup({ startTax: start });
      const form = typed(tax);
      const { view } = await page.checkClose(TOKEN, COOKIE, form);
      const seen = await seenAt(page, form);

      await page.close(TOKEN, COOKIE, form, seen, false);

      expect(view.job?.startTaxBasisPoints).toBe(start);
      expect(saved).toHaveLength(1);
      expect(saved[0]).toMatchObject({ tax_basis_points: rate, tax_cents: cents });
    },
  );
});

describe("asking again", () => {
  it("Given the owner changed the share after the check, when Close is pressed, then it asks again with the new numbers, and nothing is saved", async () => {
    const { page, row, saved, delivered } = setup();
    const form = typed();
    const seen = await seenAt(page, form);
    row.percent = 40;

    const { view, check, ask } = await page.close(TOKEN, COOKIE, form, seen, false);

    expect(ask).toBe("changed");
    expect(check).toMatchObject({ percent: 40, keepCents: 6_000, moveCents: -9_000 });
    expect(view.state).toBe("taken");
    expect(saved).toEqual([]);
    expect(delivered).toEqual([]);
  });

  it.each([
    { what: "the job's tax", change: { startTax: 1_000 }, total: 16_500, keep: 7_500 },
    { what: "the job's tax, to none", change: { startTax: null }, total: 15_000, keep: 7_500 },
    { what: "who keeps the tax", change: { techSharesTax: true }, total: 16_238, keep: 8_119 },
  ])(
    "Given the owner changed the job's tax or who keeps the tax after the check, when Close is pressed, then it asks again with the new numbers, and nothing is saved ($what)",
    async ({ change, total, keep }) => {
      const { page, row, saved } = setup({ startTax: 825 });
      const form = typed(TAX);
      const seen = await seenAt(page, form);
      Object.assign(row, change);

      const { check, ask } = await page.close(TOKEN, COOKIE, form, seen, false);

      expect(ask).toBe("changed");
      expect(check).toMatchObject({ totalCents: total, keepCents: keep });
      expect(saved).toEqual([]);
    },
  );

  it.each([
    { what: "another rate", tax: "9", rate: 900, cents: 1_350 },
    { what: "none", tax: "", rate: null, cents: null },
  ])(
    "Given the tech typed another tax than the form began with, when the owner changes the job's tax, then the typed one stays ($what)",
    async ({ tax, rate, cents }) => {
      const { page, row, saved } = setup({ startTax: 825 });
      const form = typed({ tax, start_tax: "825" });
      const seen = await seenAt(page, form);
      row.startTax = 1_000;

      const { ask } = await page.close(TOKEN, COOKIE, form, seen, false);

      expect(ask).toBeNull();
      expect(saved).toHaveLength(1);
      expect(saved[0]).toMatchObject({ tax_basis_points: rate, tax_cents: cents });
    },
  );

  it("Given a change that moves none of the numbers they saw, when Close is pressed, then the job closes", async () => {
    const { page, row, saved, delivered } = setup();
    const form = typed();
    const seen = await seenAt(page, form);
    // With no tax, who keeps it moves nothing.
    row.techSharesTax = true;

    const { view, check, ask } = await page.close(TOKEN, COOKIE, form, seen, false);

    expect({ state: view.state, check, ask }).toEqual({ state: "done", check: null, ask: null });
    expect(saved).toHaveLength(1);
    // The owner's push goes out inside the request, as after a close in the app.
    expect(delivered).toHaveLength(1);
  });

  it("Given parts that cost more than the amount, when it is closed with no confirm, then it asks and nothing is saved; with it, it closes; equal needs none", async () => {
    const above = setup();
    const tooMuch = typed({ amount: "10.00", parts: "10.01" });
    const equal = setup();
    const same = typed({ amount: "10.00", parts: "10.00" });
    const seenAbove = await seenAt(above.page, tooMuch);
    const seenEqual = await seenAt(equal.page, same);

    const asked = await above.page.close(TOKEN, COOKIE, tooMuch, seenAbove, false);
    const savedWhenAsked = above.saved.length;
    const confirmed = await above.page.close(TOKEN, COOKIE, tooMuch, seenAbove, true);
    const closed = await equal.page.close(TOKEN, COOKIE, same, seenEqual, false);

    expect(asked.ask).toBe("parts");
    expect(asked.check?.needsConfirm).toBe(true);
    expect(savedWhenAsked).toBe(0);
    expect([confirmed.ask, confirmed.view.state, above.saved.length]).toEqual([null, "done", 1]);
    expect([closed.ask, closed.view.state, equal.saved.length]).toEqual([null, "done", 1]);
  });
});

describe("a job that is closed already", () => {
  it("Given Close twice, when both arrive, then there is one ledger line, also with other amounts the second time: the first ones stay", async () => {
    const { page, saved } = setup();
    const form = typed();
    const seen = await seenAt(page, form);
    await page.close(TOKEN, COOKIE, form, seen, false);

    const { view, check, ask } = await page.close(
      TOKEN,
      COOKIE,
      typed({ amount: "20.00" }),
      seen,
      false,
    );

    expect({ state: view.state, check, ask }).toEqual({ state: "done", check: null, ask: null });
    expect(view.money).toMatchObject({ amountCents: 15_000, techShareCents: 7_500 });
    expect(saved).toHaveLength(1);
  });
});
