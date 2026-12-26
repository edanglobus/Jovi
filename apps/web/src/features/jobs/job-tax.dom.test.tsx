// Spec: agent-os/specs/2026-12-26-0900-tax-on-top (Web, B719): tax in Close the job and on the job.
import type { CorrectionPreview, JobDetail } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLOSER,
  closeAnswers,
  closeButton,
  field,
  fill,
  inPanel,
  isOff,
  omar,
  openJob,
  panel,
  pick,
  split,
  startClose,
} from "../../../test/close-job.fake";
import {
  A,
  api,
  auth,
  failed,
  later,
  ok,
  open,
  press,
  sentTo,
  setUp,
  tearDown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";
import {
  changedRate,
  changeLines,
  correctionToSave,
  didSave,
  doneMoney,
  moneyCard,
} from "./correction";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const savedRate = (taxBasisPoints: number | null) => {
  api.answers.getBusinessTaxRate = () => ok({ taxBasisPoints });
};
const previews = () => sentTo("previewJobClose").map(({ input }) => input.body);

beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: [...CLOSER, "business.manage"] };
  closeAnswers();
  savedRate(700);
  await open(<p />);
});
afterEach(tearDown);

async function openForm(parts: Partial<JobDetail> = {}) {
  await openJob(<JobsPage />, omar(), parts);
  await startClose();
  await wait(5);
}

describe("tax in Close the job", () => {
  it("Given a job with a rate, when the form opens, then Tax starts with it; without one it starts with the business's saved rate, and the business is asked only then", async () => {
    await openForm({ taxBasisPoints: 825 });
    const own = { tax: field("Tax")?.value, asks: sentTo("getBusinessTaxRate").length };

    await openForm({ taxBasisPoints: null });

    expect(own).toEqual({ tax: "8.25%", asks: 0 });
    expect(field("Tax")?.value).toBe("7%");
  });

  it("Given the owner said no tax on the job (0), then the saved rate doesn't come back", async () => {
    await openForm({ taxBasisPoints: 0 });

    expect(field("Tax")?.value).toBe("0%");
  });

  it("Given a price and a rate, then the button has all the customer pays, and the preview and the close send the rate", async () => {
    api.answers.previewJobClose = () =>
      ok(split({ taxBasisPoints: 825, taxCents: 1_073, totalCents: 14_073 }));
    await openForm({ taxBasisPoints: 825 });
    await pick("Cash");
    await wait(400);

    expect(words(closeButton())).toBe("Close job · $140.73");
    expect(previews().at(-1)).toMatchObject({ amountCents: 13_000, taxBasisPoints: 825 });
    expect(panel()).toMatch(/Tax 8\.25%\s?\$10\.73/);
    expect(panel()).toMatch(/Customer pays\s?\$140\.73/);
    // The tech hands over the business's share and the tax.
    expect(panel()).toMatch(/Dani gives you\s?\$86\.84/);

    await press(closeButton());
    expect(sentTo("closeJob")[0]?.input.body).toMatchObject({ taxBasisPoints: 825 });
  });

  it("Given an emptied field, then no tax is sent (null) and the split says nothing of tax", async () => {
    await openForm({ taxBasisPoints: 825 });
    await fill("Tax", "");
    await pick("Cash");
    await wait(400);

    expect(previews().at(-1)).toMatchObject({ taxBasisPoints: null });
    expect(words(closeButton())).toBe("Close job · $130.00");
    expect(panel()).not.toContain("Customer pays");
  });

  it('Given "101" or "abc", then nothing is sent and the field says what to type', async () => {
    await openForm({ taxBasisPoints: 825 });
    await pick("Cash");
    await wait(400);
    api.sent.length = 0;

    for (const typed of ["101", "abc"]) {
      await fill("Tax", typed);
      await wait(400);

      expect(panel(), typed).toContain("Use 0 to 100, like 8.25");
      expect(isOff(closeButton()), typed).toBe(true);
      expect(previews(), typed).toEqual([]);
    }
  });

  it("Given the saved rate is still being read, then the job can't close without it; a read that fails leaves Tax empty", async () => {
    const answer = later();
    api.answers.getBusinessTaxRate = () => answer.promise;
    await openForm({ taxBasisPoints: null });
    await pick("Cash");
    await wait(400);
    const waits = isOff(closeButton());

    answer.answer(failed("internal_error"));
    await wait(400);

    expect(waits).toBe(true);
    expect(field("Tax")?.value).toBe("");
    expect(isOff(closeButton())).toBe(false);
  });

  it("Given a tech who can't read the business's details, then Tax starts with its saved rate too", async () => {
    auth.businesses = { [A]: CLOSER };
    await openForm({ taxBasisPoints: null });

    expect(field("Tax")?.value).toBe("7%");
  });

  it("Given a typed rate, when the job's rate changes meanwhile, then the typed one stays", async () => {
    await openForm({ taxBasisPoints: 825 });
    await fill("Tax", "5");
    await pick("Cash");
    await wait(400);

    expect(previews().at(-1)).toMatchObject({ taxBasisPoints: 500 });
  });
});

describe("tax on an open job", () => {
  it("Given a job with a rate, then Edit job can change it or empty it (0)", async () => {
    auth.businesses = { [A]: [...CLOSER, "business.manage", "customer.edit"] };
    for (const [typed, sent] of [
      ["5", 500],
      ["", 0],
    ] as const) {
      api.sent.length = 0;
      await openJob(<JobsPage />, omar(), { taxBasisPoints: 825 });
      await press(inPanel("Edit job"));
      expect(field("Tax")?.value).toBe("8.25%");
      await fill("Tax", typed);

      await press(inPanel("Save changes"));

      expect(sentTo("editJob").map(({ input }) => input.body)).toEqual([
        { businessId: A, taxBasisPoints: sent },
      ]);
    }
  });
});

const job = omar({ status: "done", paymentMethod: "cash", closedAt: "2026-12-22T20:10:00.000Z" });
const money = {
  amountCents: 10_000,
  techShareCents: 4_000,
  businessShareCents: 6_000,
  businessKeepsCents: 6_000,
};
const taxed = { ...money, taxBasisPoints: 800, taxCents: 800, totalCents: 10_800 };
const preview = (parts: Partial<CorrectionPreview> = {}): CorrectionPreview => ({
  techPercent: 40,
  partsCents: 0,
  paidTo: "tech",
  now: taxed,
  after: null,
  ...parts,
});

describe("tax on a done job", () => {
  it("Given a job closed with tax, then Money shows what was paid, the price and the tax, and what the tech hands over has the tax", () => {
    const shown = doneMoney(job, preview());

    expect(shown.amount).toBe("$108.00");
    expect(shown.lines.map(({ label, value }) => `${label} ${value}`)).toEqual([
      "Price $100.00",
      "Tax 8% $8.00",
      "Tech share 40%",
      "Dani keeps $40.00",
      "Dani gives you $68.00",
    ]);
    expect(moneyCard(job, preview(), "UTC").lines.slice(0, 3)).toEqual([
      { kind: "price", label: "Price", value: "$100.00" },
      { kind: "tax", label: "Tax 8%", value: "$8.00" },
      { kind: "paid", label: "Customer paid", value: "$108.00" },
    ]);
  });

  it("Given a job closed without tax, or by an older API, then Money is as before", () => {
    for (const now of [
      money,
      { ...money, taxBasisPoints: null, taxCents: 0, totalCents: 10_000 },
    ]) {
      const shown = doneMoney(job, preview({ now }));

      expect(shown.amount).toBe("$100.00");
      expect(shown.lines.map((one) => one.key)).toEqual(["share", "tech", "you"]);
      expect(moneyCard(job, preview({ now }), "UTC").lines[0]?.kind).toBe("paid");
    }
  });

  it("Given Correct the amount, then a changed rate alone can be saved, the same one can't, and a wrong one never", () => {
    const save = (tax: string | null, amount = "") =>
      correctionToSave(amount, null, preview(), "Wrong tax", tax);

    expect(save("8.25")).toEqual({ cents: 10_000, techPercent: null, taxBasisPoints: 825 });
    expect(save("")).toMatchObject({ taxBasisPoints: 0 });
    expect(save("8%")).toBeNull();
    expect(save(null)).toBeNull();
    expect(save("101", "200")).toBeNull();
    expect(save(null, "200")).toMatchObject({ cents: 20_000, taxBasisPoints: null });
    expect(changedRate("", preview({ now: money }))).toBeNull();
  });

  it("Given a new split, then the business's line has the tax; and a lost save counts only with its rate", () => {
    const after = { ...taxed, taxBasisPoints: 1_000, taxCents: 1_000, totalCents: 11_000 };
    const sent = { cents: 10_000, techPercent: null, taxBasisPoints: 1_000 };

    expect(changeLines(job, preview({ after }))[1]?.change).toBe("$68.00 → $70.00");
    expect(didSave(sent, preview())).toBe(false);
    expect(didSave(sent, preview({ now: after }))).toBe(true);
  });
});
