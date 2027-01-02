// Spec: agent-os/specs/2026-12-26-0900-tax-on-top (Web, B719): tax in Close the job and on the job.
import type { CorrectionPreview, JobDetail } from "@jovi/shared";
import { act } from "react";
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
  DANI,
  detailsOf,
  doneJob,
  failed,
  later,
  moneyPreview,
  OWNER,
  ok,
  open,
  openButton,
  openFresh,
  page,
  press,
  rowOf,
  sentTo,
  setUp,
  sharePreview,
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
  it("Given a job with a rate, when the form opens, then Tax starts with it, and the business's saved rate is not asked", async () => {
    await openForm({ taxBasisPoints: 825 });

    expect(field("Tax")?.value).toBe("8.25%");
    expect(sentTo("getBusinessTaxRate")).toHaveLength(0);
  });

  it("Given a job without a rate, when the form opens, then Tax starts with the business's saved rate", async () => {
    await openForm({ taxBasisPoints: null });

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

    expect(words(closeButton())).toBe("Close job, $140.73");
    expect(previews().at(-1)).toMatchObject({ amountCents: 13_000, taxBasisPoints: 825 });
    expect(panel()).toMatch(/Tax 8\.25%\s?\$10\.73/);
    expect(panel()).toMatch(/Customer pays\s?\$140\.73/);
    // The tech hands over the business's share and the tax.
    expect(panel()).toMatch(/Dani owes you\s?\$86\.84/);

    await press(closeButton());
    expect(sentTo("closeJob")[0]?.input.body).toMatchObject({ taxBasisPoints: 825 });
  });

  it("Given an emptied field, then no tax is sent (null) and the split says nothing of tax", async () => {
    await openForm({ taxBasisPoints: 825 });
    await fill("Tax", "");
    await pick("Cash");
    await wait(400);

    expect(previews().at(-1)).toMatchObject({ taxBasisPoints: null });
    expect(words(closeButton())).toBe("Close job, $130.00");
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
    expect(panel()).toContain("Couldn't read your saved tax rate");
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

async function typeReason(text: string) {
  const label = [...document.querySelectorAll("label")].find((one) =>
    words(one).startsWith("Reason"),
  );
  const box =
    label?.querySelector<HTMLElement>("input, textarea") ??
    document.getElementById(label?.htmlFor ?? "");
  if (!box) throw new Error("No Reason field");
  const proto = box instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  act(() => {
    Object.getOwnPropertyDescriptor(proto.prototype, "value")?.set?.call(box, text);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await wait(300);
}

describe("tax on the job's panel", () => {
  const closed = () =>
    doneJob({ customerName: "Sarah Miller", techId: DANI, techName: "Dani", amountCents: 10_000 });
  const openDone = async (actions: readonly string[]) => {
    auth.businesses = { [A]: [...OWNER, ...actions] };
    const row = closed();
    api.table = () => page([row]);
    api.answers.getJobDetail = (input) => {
      const answer = detailsOf([row])(input) as { ok: true; value: { job: object } };
      return ok({ job: { ...answer.value.job, taxBasisPoints: 800 } });
    };
    api.answers.getJobClosePhoto = () => ok({ photo: null });
    api.answers.previewJobPercent = sharePreview;
    await openFresh(<JobsPage />);
    await press(openButton(rowOf("Sarah Miller")));
  };

  it("Given an open job with a rate, then Money shows it", async () => {
    auth.businesses = { [A]: [...CLOSER, "job.view_all", "team.manage"] };
    api.answers.previewJobPercent = sharePreview;
    await openJob(<JobsPage />, omar(), { taxBasisPoints: 825, quotedPriceCents: 10_000 });

    expect(panel()).toContain("Tax 8.25%");
  });

  it("Given a done job and a person who can't correct it, then Money shows the price, the tax and all that was paid", async () => {
    await openDone([]);

    const shown = panel();
    for (const one of ["$108.00", "$100.00", "Tax 8%", "$8.00"]) expect(shown).toContain(one);
  });

  // Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices (B1011)
  it("Given a service fee and a part with a price, then Money says the customer's lines, then the cost and the shares; of another amount it says none of them", async () => {
    const lined = {
      amountCents: 18_500,
      taxBasisPoints: null,
      taxCents: 0,
      totalCents: 18_500,
      paymentMethod: "card",
      paidTo: "business",
      techPercent: 35,
      businessPercent: 65,
      techName: "Dani Reyes",
      businessName: "Bright Home",
      customerLines: {
        jobCents: 6_100,
        serviceFeeCents: 4_900,
        parts: [{ name: "Deadbolt", quantity: 1, customerCents: 7_500 }],
      },
      parts: [
        { name: "Deadbolt", quantity: 1, costCents: 1_200, customerCents: 7_500, paidBy: "tech" },
      ],
      partsAboveCostCents: 6_300,
      partsByTechCents: 1_200,
      partsByBusinessCents: 0,
      techCutCents: 6_055,
      businessCutCents: 11_245,
      receiptSentAt: null,
    };
    api.answers.previewJobCorrection = () => ok({ preview: moneyPreview() });
    api.answers.getJobMoney = () => ok({ money: lined });
    await openDone(["job.change_amount_after_close"]);
    await wait(5);

    const shown = panel();
    for (const one of ["Service fee", "$49.00", "How it splits", "Deadbolt cost, back to Dani"])
      expect(shown).toContain(one);
    expect(shown).toContain("Deadbolt sold for $63 more than it cost. That is split too.");

    api.answers.getJobMoney = () => ok({ money: { ...lined, amountCents: 20_000 } });
    await openDone(["job.change_amount_after_close"]);
    await wait(5);
    expect(panel()).not.toContain("How it splits");
  });

  it("Given Fix the amount, when another rate is typed, then the split is asked with it and Save sends it with the saved price", async () => {
    const now = {
      amountCents: 10_000,
      techShareCents: 3_500,
      businessShareCents: 6_500,
      businessKeepsCents: 6_500,
      taxBasisPoints: 800,
      taxCents: 800,
      totalCents: 10_800,
    };
    api.answers.previewJobCorrection = () => ok({ preview: { ...moneyPreview({}), now } });
    await openDone(["job.change_amount_after_close"]);
    await press(inPanel("Fix the amount"));
    expect(field("Tax")?.value).toBe("8%");

    await fill("Tax", "5");
    await wait(400);
    await typeReason("Wrong tax");
    await press(inPanel("Save correction"));

    expect(sentTo("previewJobCorrection").at(-1)?.input.query).toMatchObject({
      taxBasisPoints: 500,
    });
    expect(sentTo("correctJobAmount").map(({ input }) => input.body)).toMatchObject([
      { amountCents: 10_000, taxBasisPoints: 500, reason: "Wrong tax" },
    ]);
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
      "Dani owes you $68.00",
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

  it("Given Fix the amount, then a changed rate alone can be saved, the same one can't, and a wrong one never", () => {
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
