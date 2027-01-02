// Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933), "Screens". The whole Jobs page with its hooks in
// happy-dom, in the new look.
import type { JobDetail, JobsTableRow, NotPaid } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLOSER,
  closeAnswers,
  closed,
  fill,
  ME,
  omar,
  pick,
  radio,
  radioNames,
} from "../../../test/close-job.fake";
import {
  A,
  api,
  auth,
  detailsOf,
  dialog,
  failed,
  named,
  openButton,
  openFresh,
  page,
  press,
  rowOf,
  sentTo,
  settle,
  setUp,
  tearDown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);
vi.mock("../../config", () => ({ getConfig: () => ({ EXPO_PUBLIC_NEW_LOOK: "on" }) }));

const PRICED: NotPaid = {
  amountCents: 20_000,
  taxBasisPoints: 825,
  taxCents: 1_650,
  totalCents: 21_650,
};
const NO_PRICE: NotPaid = {
  amountCents: null,
  taxBasisPoints: null,
  taxCents: null,
  totalCents: null,
};

const panel = () => dialog() as HTMLElement;
/** The window over the page or the panel. */
const windowOver = () =>
  [...document.querySelectorAll<HTMLElement>("[data-dialog]")].find(
    (one) => one.getAttribute("role") === "dialog",
  );
const inWindow = (name: string) => named(windowOver() as HTMLElement, name);
const button = (scope: Element | undefined, name: RegExp) =>
  [...(scope?.querySelectorAll("button") ?? [])].find((one) => name.test(words(one)));
const isOff = (one: HTMLButtonElement | undefined) => one?.disabled ?? true;

function show(row: JobsTableRow, parts: Partial<JobDetail> = {}) {
  api.table = () => page([row]);
  api.answers.getJobDetail = detailsOf([row], parts);
}
async function openJob(row: JobsTableRow, parts: Partial<JobDetail> = {}) {
  show(row, parts);
  await openFresh(<JobsPage />);
  await press(openButton(rowOf(row.customerName ?? row.jobType.name)));
}
/** Dani's job, closed and not paid. */
const owed = (notPaid: NotPaid, parts: Partial<JobsTableRow> = {}) =>
  omar({ status: "done", closedAt: "2026-12-22T18:00:00.000Z", notPaid, ...parts });

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: CLOSER };
  auth.userId = ME;
  closeAnswers();
  api.answers.closeJob = (input: Parameters<typeof closed>[0]) => {
    const { result, amountCents = null } = (input.body ?? {}) as Record<string, unknown>;
    const paid = { ...input, body: { ...input.body, amountCents: amountCents ?? 0 } };
    const answer = closed(paid) as { ok: true; value: { close: object } };
    if (result === "not_paid") {
      Object.assign(answer.value.close, {
        money: null,
        notPaid: { ...NO_PRICE, amountCents, totalCents: amountCents },
      });
    }
    return answer;
  };
  api.answers.markJobPaid = closed;
});
afterEach(tearDown);

describe("Close the job, the customer pays later", () => {
  const openForm = async (parts: Partial<JobsTableRow> = {}) => {
    await openJob(omar(parts));
    await press(named(panel(), "Close the job"));
  };

  it("Given no price, then only Not paid can close it, and it says that the price is asked later", async () => {
    await openForm({ quotedPriceCents: null });
    await fill("Price", "");
    await pick("Cash");
    expect(isOff(button(panel(), /^Close job/))).toBe(true);
    expect(words(panel())).toContain("Add the price, or pick Not paid yet");

    await pick("Not paid yet");
    expect(words(panel())).toContain("You add the price when it's paid.");
    await press(button(panel(), /^Close, not paid$/));
    await settle();

    const body = sentTo("closeJob")[0]?.input.body as Record<string, unknown>;
    expect(body).toMatchObject({ result: "not_paid" });
    expect(body).not.toHaveProperty("amountCents");
    expect(words(panel())).toContain("Job closed, not paid");
  });

  it("Given a price and Not paid, then who has the money and the split are not asked, and the price goes with it", async () => {
    await openForm();
    await fill("Price", "200");
    await pick("Cash");
    expect(radioNames().some((name) => /has it/.test(name))).toBe(true);

    await pick("Not paid yet");
    await wait(400);

    expect(radioNames().some((name) => /has it/.test(name))).toBe(false);
    expect(words(panel())).not.toContain("The split");
    expect(words(panel())).toContain("Dani's part is counted when you mark it paid.");
    await press(button(panel(), /^Close, not paid$/));
    await settle();
    const body = sentTo("closeJob")[0]?.input.body;
    expect(body).toMatchObject({ result: "not_paid", amountCents: 20_000 });
    expect(body).not.toHaveProperty("paymentMethod");
  });

  it("Given a service fee and no price, then it doesn't say that the price can come later", async () => {
    await openForm({ quotedPriceCents: null });
    await fill("Price", "");
    await fill("Service fee (optional)", "49");
    await pick("Not paid yet");
    expect(isOff(button(panel(), /^Close, not paid$/))).toBe(true);
    expect(words(panel())).toContain("Add the price");
    expect(words(panel())).not.toContain("You add the price when it's paid.");
  });

  it("Given it was closed here as not paid, when it is marked paid, then it no longer says not paid", async () => {
    const { id } = omar();
    await openForm({ id });
    await pick("Not paid yet");
    const row = owed(PRICED, { id });
    show(row, { notPaid: PRICED });
    await press(button(panel(), /^Close, not paid$/));
    await settle();
    expect(words(panel())).toContain("Job closed, not paid");

    await press(named(panel(), "Mark paid"));
    await press(inChips("Card"));
    await press(inChips("Dani has it"));
    show({ ...row, notPaid: null, amountCents: 20_000, paymentMethod: "card" }, { notPaid: null });
    await press(button(windowOver(), /^Mark paid/));
    await settle();
    expect(words(panel())).not.toContain("Job closed, not paid");
  });

  it("Given Not paid was picked, when another way is, then it closes as paid", async () => {
    await openForm();
    await pick("Not paid yet");
    await pick("Venmo");
    expect(radio("Not paid yet")?.getAttribute("aria-checked")).toBe("false");
    await press(button(panel(), /^Close job/));
    await settle();
    expect(sentTo("closeJob")[0]?.input.body).toMatchObject({
      result: "done",
      paymentMethod: "venmo",
    });
  });

  it("Given a price that can't be read, then Not paid doesn't close it without one", async () => {
    await openForm();
    await fill("Price", "12.345");
    await pick("Not paid yet");
    expect(isOff(button(panel(), /^Close, not paid$/))).toBe(true);
  });

  it("Given an owner's own job, when Not paid yet is pressed in the one question, then it closes with its price", async () => {
    await openJob(omar({ techId: ME, techName: "Sam Carter" }));
    await press(named(panel(), "Close the job"));
    await press(inWindow("Not paid yet"));
    await settle();
    expect(sentTo("closeJob")[0]?.input.body).toMatchObject({
      result: "not_paid",
      amountCents: 13_000,
    });
  });

  it("Given its invoice is paid already, when it is closed as not paid, then it says so and stays open", async () => {
    api.answers.closeJob = () => failed("invoice_paid");
    await openForm();
    await pick("Not paid yet");
    await press(button(panel(), /^Close, not paid$/));
    await settle();

    expect(words(document.body)).toContain(
      "The customer already paid this invoice. Choose how they paid.",
    );
  });
});

describe("a job closed as not paid", () => {
  const openTab = (name: string) =>
    press(
      [...panel().querySelectorAll<HTMLElement>('[role="tab"]')].find((one) => words(one) === name),
    );

  it("Given an owner's own job, then nothing speaks of a part, and Parts says when they show", async () => {
    await openJob(owed(PRICED, { techId: ME, techName: "Sam Carter" }), {
      notPaid: PRICED,
      techId: ME,
    });
    await openTab("Money");
    expect(words(panel())).toContain("$216.50");
    expect(words(panel())).not.toContain("part is counted");
    await openTab("Parts, photos");
    expect(words(panel())).toContain("The parts show here when the job is marked paid.");
  });

  it("Given one with a price, then its row and its panel say what is owed, and nothing says it was paid", async () => {
    const row = owed(PRICED);
    await openJob(row, { notPaid: PRICED });

    expect(words(rowOf("Omar Haddad"))).toMatch(/Not paid/);
    expect(words(rowOf("Omar Haddad"))).toContain("$216.50");
    expect(words(panel())).not.toContain("Fix the amount");
    await press(
      [...panel().querySelectorAll<HTMLElement>('[role="tab"]')].find(
        (one) => words(one) === "Money",
      ),
    );
    expect(words(panel())).toContain("$216.50");
    expect(words(panel())).toContain("Dani's part is counted when you mark it paid.");
    expect(sentTo("previewJobCorrection")).toHaveLength(0);
  });

  it("Given one with no price, then it says No price yet", async () => {
    await openJob(owed(NO_PRICE), { notPaid: NO_PRICE });
    await press(
      [...panel().querySelectorAll<HTMLElement>('[role="tab"]')].find(
        (one) => words(one) === "Money",
      ),
    );
    expect(words(panel())).toContain("No price yet");
  });

  it("Given Mark paid, then the amount is in the question, and it goes once it says how and who has it", async () => {
    const row = owed(PRICED);
    await openJob(row, { notPaid: PRICED });
    await press(named(panel(), "Mark paid"));

    expect(words(windowOver())).toContain("How did Omar pay $216.50?");
    expect(windowOver()?.querySelector('input[inputmode="decimal"]')).toBeNull();
    const send = () => button(windowOver(), /^Mark paid/);
    // The gray button says what is missing (B957).
    expect(isOff(button(windowOver(), /^Pick how they paid$/))).toBe(true);

    await press(inChips("Card"));
    await press(inChips("Dani has it"));
    show({ ...row, notPaid: null, amountCents: 20_000, paymentMethod: "card" }, { notPaid: null });
    await press(send());
    await settle();

    expect(sentTo("markJobPaid")[0]?.input).toMatchObject({
      params: { jobId: row.id },
      body: { amountCents: 20_000, paymentMethod: "card", paidTo: "tech" },
    });
    expect(windowOver()).toBeUndefined();
    expect(words(rowOf("Omar Haddad"))).toContain("Paid, card");
  });

  it("Given the amount was different, when that is pressed, then the price can be changed, with the tax beside it", async () => {
    await openJob(owed(PRICED), { notPaid: PRICED });
    await press(named(panel(), "Mark paid"));
    await press(inWindow("The amount was different"));
    expect(words(windowOver())).toContain("How did Omar pay?");
    expect(windowOver()?.querySelector<HTMLInputElement>('input[inputmode="decimal"]')?.value).toBe(
      "200.00",
    );
    expect(words(windowOver())).toContain("$216.50 with the tax");
    expect(words(windowOver())).not.toContain("The amount was different");
  });

  it("Given no price yet, then it can't be sent without one", async () => {
    await openJob(owed(NO_PRICE), { notPaid: NO_PRICE });
    await press(named(panel(), "Mark paid"));
    await press(inChips("Cash"));
    expect(words(windowOver())).toContain("Add the price");
    expect(isOff(button(windowOver(), /^Mark paid/))).toBe(true);
  });

  it("Given the parts cost more, then it asks, and Mark paid anyway sends it with the yes", async () => {
    api.answers.markJobPaid = (input: Parameters<typeof closed>[0]) =>
      (input.body as { confirmPartsAboveAmount?: boolean }).confirmPartsAboveAmount
        ? closed(input)
        : failed("parts_above_amount_not_confirmed");
    await openJob(owed(PRICED), { notPaid: PRICED });
    await press(named(panel(), "Mark paid"));
    await press(inChips("Cash"));
    await press(button(windowOver(), /^Mark paid/));
    await settle();
    const check = document.querySelector('[role="alertdialog"]') as HTMLElement;
    await press(named(check, "Mark paid anyway"));
    await settle();
    expect(sentTo("markJobPaid").map(({ input }) => input.body)).toMatchObject([
      { confirmPartsAboveAmount: false },
      { confirmPartsAboveAmount: true },
    ]);
    expect(windowOver()).toBeUndefined();
  });

  it("Given somebody marked it paid already, then it says so and can't be sent again", async () => {
    api.answers.markJobPaid = () => failed("illegal_status_change");
    await openJob(owed(PRICED), { notPaid: PRICED });
    await press(named(panel(), "Mark paid"));
    await press(inChips("Cash"));
    await press(button(windowOver(), /^Mark paid/));
    await settle();
    expect(words(windowOver())).toContain("This job changed. Nothing was saved from here.");
    expect(isOff(button(windowOver(), /^Mark paid/))).toBe(true);
  });

  it("Given an owner's own job, then who has the money is not asked", async () => {
    await openJob(owed(PRICED, { techId: ME, techName: "Sam Carter" }), { notPaid: PRICED });
    await press(named(panel(), "Mark paid"));
    await press(inChips("Cash"));
    expect(words(windowOver())).not.toContain("Who has the money?");
  });

  it("Given a person who may not close jobs, then there is no Mark paid", async () => {
    auth.businesses = { [A]: CLOSER.filter((one) => one !== "job.close") };
    await openJob(owed(PRICED), { notPaid: PRICED });
    expect(named(panel(), "Mark paid")).toBeUndefined();
  });
});

describe("the Not paid list", () => {
  it("Given a job with a sent invoice too, when Mark paid is pressed on its line, then the job's own window opens, not the invoice's", async () => {
    const unpaidInvoice = {
      id: "0193b6a0-7c00-7000-8000-0000000000f1",
      number: 7,
      totalCents: 21_650,
    };
    show(owed(PRICED, { unpaidInvoice }));
    await openFresh(<JobsPage />);
    const pill = [...document.querySelectorAll<HTMLElement>('[role="radio"], button')].find(
      (one) => words(one) === "Not paid",
    );
    await press(pill);
    await settle();
    await press(document.querySelector<HTMLElement>('[aria-label="Mark paid for Omar Haddad"]'));

    expect(words(windowOver())).toContain("How did Omar pay $216.50?");
    expect(sentTo("payInvoice")).toHaveLength(0);
    await press(inWindow("Cancel"));
    expect(windowOver()).toBeUndefined();
  });
});

/** A chip or a part of a control in the window. */
function inChips(name: string) {
  return [...(windowOver()?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])].find(
    (one) => words(one) === name,
  );
}
