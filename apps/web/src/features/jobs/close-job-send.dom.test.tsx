// Spec: agent-os/specs/2026-12-23-0016-web-close-job (B321): sending the close, its failures, and
// who may. Money: the exact body and its Idempotency-Key.
import { closeJob } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addPart,
  backLink,
  CLOSER,
  closeAnswers,
  closeButton,
  closed,
  field,
  fill,
  inPanel,
  isOff,
  ME,
  omar,
  openJob,
  panel,
  pick,
  picked,
  startClose,
} from "../../../test/close-job.fake";
import {
  A,
  api,
  auth,
  detailsOf,
  dialog,
  doneJob,
  failed,
  host,
  moneyPreview,
  named,
  ok,
  open,
  openButton,
  page,
  press,
  readAgain,
  rowOf,
  sections,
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

beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: CLOSER };
  closeAnswers();
  api.answers.previewJobCorrection = () => ok({ preview: moneyPreview() });
  await open(<p />);
});
afterEach(tearDown);

async function filled(parts: Parameters<typeof omar>[0] = {}) {
  const row = await openJob(<JobsPage />, omar(parts));
  await startClose();
  await pick("Cash");
  await wait(400);
  return row;
}
const closes = () =>
  sentTo("closeJob").map(({ input }) => ({
    jobId: input.params?.jobId,
    body: input.body as unknown,
    key: (input as unknown as { idempotencyKey?: string }).idempotencyKey,
  }));
const typed = () => ({
  amount: field("Customer paid")?.value,
  method: picked().includes("Cash"),
  parts: panel().includes("1 part · $12.00"),
});
const QUESTION = "The parts cost more than the job.";
const question = () =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]')].find((one) =>
    words(one).includes("Are you sure?"),
  );

describe("closing", () => {
  it("Given a filled form, when Close job is pressed, then `closeJob` is sent once with `done`, the cents, parts, method, who has the money and an `Idempotency-Key`, even on two quick presses", async () => {
    api.answers.closeJob = () => new Promise(() => undefined);
    const row = await filled();
    await addPart("Deadbolt", "12.00", 1, "tech");
    const button = closeButton();

    button?.click();
    button?.click();
    await settle();

    const [sent, ...others] = closes();
    expect(others).toEqual([]);
    expect(sent?.jobId).toBe(row.id);
    expect(sent?.key).toEqual(expect.any(String));
    expect(sent?.key).not.toBe("");
    expect(sent?.body).toEqual({
      businessId: A,
      result: "done",
      amountCents: 13_000,
      parts: [{ name: "Deadbolt", quantity: 1, costCents: 1_200, paidBy: "tech" }],
      paymentMethod: "cash",
      paidTo: "tech",
      confirmPartsAboveAmount: false,
      techId: row.techId,
    });
    expect(closeJob.body.safeParse(sent?.body).success).toBe(true);
  });

  it('Given the job closed, then the panel shows the job with its saved money first and "Job closed", and the list is read again', async () => {
    const row = await filled();
    const done = doneJob({ ...row, status: "done", amountCents: 13_000, paymentMethod: "cash" });
    api.answers.closeJob = (input) => {
      api.table = () => page([done]);
      api.answers.getJobDetail = detailsOf([done]);
      return closed(input);
    };
    const asked = api.asked.length;

    await press(closeButton());

    expect(sections()[0]).toBe("Money");
    expect(panel()).toContain("Job closed");
    expect(panel()).toContain("$72.55");
    expect(closeButton()).toBeUndefined();
    expect(api.asked.length).toBeGreaterThan(asked);
  });

  it("Given no answer, when Try again is pressed with nothing changed, then the same key and body are sent", async () => {
    api.answers.closeJob = () => failed("service_unavailable");
    await filled();
    await press(closeButton());

    await press(inPanel("Try again"));

    const [first, second] = closes();
    expect(second).toEqual(first);
    expect(first?.key).toEqual(expect.any(String));
  });

  it("Given no answer, when a value is changed and it is sent again, then the key is new", async () => {
    api.answers.closeJob = () => failed("service_unavailable");
    await filled();
    await press(closeButton());

    await fill("Customer paid", "140");
    await press(closeButton());

    const [first, second] = closes();
    expect(second?.body).toMatchObject({ amountCents: 14_000 });
    expect(second?.key).toEqual(expect.any(String));
    expect(second?.key).not.toBe(first?.key);
  });

  it("Given no answer, when the job is then read as done, then the form never says nothing was saved", async () => {
    api.answers.closeJob = () => failed("service_unavailable");
    const row = await filled();
    await press(closeButton());
    api.answers.getJobDetail = detailsOf([row], { status: "done" });

    await readAgain();

    expect(panel()).not.toContain("Nothing was saved from here.");
    expect(panel()).toContain("Your last try may have closed it");
    expect(isOff(closeButton())).toBe(true);
  });

  it("Given a close in flight, when the panel is closed and opened again on the job and it fails, then the panel says why and a new form starts clean", async () => {
    let answer: (value: unknown) => void = () => undefined;
    api.answers.closeJob = () => new Promise((resolve) => (answer = resolve));
    await filled();
    await fill("Customer paid", "99");
    await press(closeButton());
    await press(inPanel("Close"));
    await press(openButton(rowOf("Omar Haddad")));
    await startClose();
    const waits = isOff(field("Customer paid"));

    answer(failed("internal_error"));
    await settle();
    const amount = field("Customer paid")?.value;
    await press(backLink());

    expect(waits).toBe(true);
    expect(amount).toBe("130.00");
    expect(panel()).toContain("Couldn't close");
    expect(closes()).toHaveLength(1);
  });

  it("Given any failed close, then the reason shows and everything typed is still there", async () => {
    for (const code of ["service_unavailable", "internal_error", "rate_limited"]) {
      api.answers.closeJob = () => failed(code);
      await filled();
      await addPart("Deadbolt", "12.00");
      const before = panel();

      await press(closeButton());

      expect(dialog()?.querySelector('[role="alert"]'), code).not.toBeNull();
      expect(panel(), code).not.toBe(before);
      expect(typed(), code).toEqual({ amount: "130.00", method: true, parts: true });
      expect(isOff(closeButton()), code).toBe(false);
    }
  });

  it("Given the tech closed it meanwhile, when the close answers 409 `illegal_status_change` or 404, then the panel says the job changed, offers Back to the job and reads it again", async () => {
    for (const code of ["illegal_status_change", "not_found"]) {
      api.answers.closeJob = () => failed(code);
      await filled();
      const reads = sentTo("getJobDetail").length;

      await press(closeButton());
      const said = panel();
      await press(inPanel("Back to the job"));

      expect(said, code).toContain("This job changed. Nothing was saved from here.");
      expect(sentTo("getJobDetail").length, code).toBeGreaterThan(reads);
      expect(field("Customer paid"), code).toBeUndefined();
    }
  });

  // Spec: agent-os/specs/2026-12-23-0951-owner-close-early (B521).
  it("Given the form is open on an accepted job, when the tech moves it to on the way or arrived, then the form and what was typed stay and it can still be closed", async () => {
    const row = await filled({ status: "accepted" });
    await fill("Customer paid", "150.25");

    for (const status of ["on_the_way", "arrived"] as const) {
      api.answers.getJobDetail = detailsOf([row], { status });
      await readAgain();

      expect(panel(), status).not.toContain("This job changed");
      expect(field("Customer paid")?.value, status).toBe("150.25");
    }
    await press(closeButton());

    expect(closes().map(({ body }) => body)).toMatchObject([
      { result: "done", amountCents: 15_025 },
    ]);
  });

  it("Given the form is open on an accepted job, when the job is given back, canceled or done, then it says the job changed and the button is off", async () => {
    for (const status of ["new", "canceled", "done"] as const) {
      const row = await filled({ status: "accepted" });
      api.answers.getJobDetail = detailsOf([row], { status });

      await readAgain();

      expect(panel(), status).toContain("This job changed. Nothing was saved from here.");
      expect(isOff(closeButton()), status).toBe(true);
    }
  });

  it("Given a close in flight, then the fields, Back and Cancel are off; given the panel was closed and it fails, then the page names the job and why", async () => {
    let answer: (value: unknown) => void = () => undefined;
    api.answers.closeJob = () => new Promise((resolve) => (answer = resolve));
    const row = await filled();
    await press(closeButton());
    const off = {
      amount: isOff(field("Customer paid")),
      cancel: isOff(inPanel("Cancel")),
      close: isOff(closeButton()),
    };
    await press(backLink());
    const stayed = field("Customer paid") !== undefined;

    await press(inPanel("Close"));
    answer(failed("internal_error"));
    await settle();

    expect(off).toEqual({ amount: true, cancel: true, close: true });
    expect(stayed).toBe(true);
    expect(dialog()).toBeNull();
    const banner = words(host.querySelector('[role="alert"]'));
    expect(banner).toContain(`${row.jobType.name} · #${row.number}`);
    expect(banner).toContain("Something went wrong. Open the job to see if it closed.");
  });

  it('Given parts above the amount, then "Are you sure? The parts cost more than the job." shows and nothing is sent; Close anyway sends the confirm flag, Cancel or Escape keeps the form', async () => {
    await filled();
    await addPart("Safe", "200.00", 1, "tech");

    await press(closeButton());
    const asked = words(question());
    await press(named(question() ?? document.body, "Cancel"));
    const afterCancel = { open: question() !== undefined, amount: field("Customer paid")?.value };
    await press(closeButton());
    act(() => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      );
    });
    await settle();
    const afterEscape = { open: question() !== undefined, amount: field("Customer paid")?.value };
    const sentBefore = closes().length;
    await press(closeButton());
    await press(named(question() ?? document.body, "Close anyway"));

    expect(asked).toContain(QUESTION);
    expect([afterCancel, afterEscape]).toEqual(Array(2).fill({ open: false, amount: "130.00" }));
    expect(sentBefore).toBe(0);
    expect(closes()).toHaveLength(1);
    expect(closes()[0]?.body).toMatchObject({ confirmPartsAboveAmount: true, amountCents: 13_000 });
  });

  it("Given the API answers `parts_above_amount_not_confirmed`, then the same question shows", async () => {
    api.answers.closeJob = (input) =>
      input.body?.confirmPartsAboveAmount
        ? closed(input)
        : failed("parts_above_amount_not_confirmed");
    await filled();

    await press(closeButton());
    const asked = words(question());
    await press(named(question() ?? document.body, "Close anyway"));

    expect(asked).toContain(QUESTION);
    expect(closes().map(({ body }) => body)).toMatchObject([
      { confirmPartsAboveAmount: false },
      { confirmPartsAboveAmount: true },
    ]);
  });
});

// Spec: agent-os/specs/2026-12-23-2336-close-for-the-seen-tech (B535)
describe("the tech the form opened on", () => {
  it("Given the form is open on Dani's job, when the split is asked and the job is closed, then both send Dani's id", async () => {
    const row = await filled();

    await press(closeButton());

    const asked = sentTo("previewJobClose").map(({ input }) => input.body);
    expect(row.techId).toEqual(expect.any(String));
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.at(-1)).toMatchObject({ techId: row.techId });
    expect(closes()[0]?.body).toMatchObject({ techId: row.techId });
  });
});

describe("permissions", () => {
  // The closer and the ledger move are the API's (close_job.sql); here the owner only sends.
  it("Given an owner and Dani's `arrived` job, when the owner closes it, then the closer is the owner and the ledger move is Dani's", async () => {
    auth.userId = ME;
    const row = await filled();

    await press(closeButton());

    expect(closes()).toHaveLength(1);
    expect(closes()[0]?.jobId).toBe(row.id);
    expect(Object.keys(closes()[0]?.body as object).sort()).toEqual([
      "amountCents",
      "businessId",
      "confirmPartsAboveAmount",
      "paidTo",
      "parts",
      "paymentMethod",
      "result",
      "techId",
    ]);
  });

  it("Given a 403, then the form says the person can't close this job, with no Try again", async () => {
    api.answers.closeJob = () => failed("permission_denied");
    await filled();

    await press(closeButton());

    expect(panel()).toMatch(/can't close/i);
    expect(inPanel("Try again")).toBeUndefined();
    expect(field("Customer paid")?.value).toBe("130.00");
  });
});

describe("shared with the phone", () => {
  // The same literal the phone's `closeBody` makes (close-form.test.ts), plus the tech the owner
  // saw, which only the web sends (B535).
  it("Given the same amount in cents, parts and method, then the web and the phone send the same body", async () => {
    const row = await filled();
    await fill("Customer paid", "185");
    await addPart("Wire nuts", "18.20", 2, "tech");

    await press(closeButton());
    const confirm = question();

    expect(confirm).toBeUndefined();
    expect(closes()[0]?.body).toEqual({
      businessId: A,
      result: "done",
      amountCents: 18_500,
      parts: [{ name: "Wire nuts", quantity: 2, costCents: 3_640, paidBy: "tech" }],
      paymentMethod: "cash",
      paidTo: "tech",
      confirmPartsAboveAmount: false,
      techId: row.techId,
    });
  });
});
