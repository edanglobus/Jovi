// Spec: agent-os/specs/2026-12-23-2230-web-create-invoice (B562), "Send" and "Send as already paid".
// The page on a test router with the real AuthGate; markup assumed in test/invoice-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  badge,
  button,
  cardOf,
  check,
  failed,
  field,
  fields,
  held,
  inCheck,
  invoice,
  invoiceWrites,
  isOff,
  JOB,
  keysOf,
  last,
  news,
  offlineFailure,
  ok,
  openOver,
  openWith,
  pickWay,
  press,
  readAgain,
  real,
  sentTo,
  server,
  settle,
  setUp,
  shown,
  tearDown,
  type,
  words,
} from "../../../test/invoice-page.fake";
import { InvoicePage } from ".";

vi.mock("../../api", async () => (await import("../../../test/invoice-page.fake")).fakeApi);
vi.mock(
  "../auth/hooks/use-session",
  async () => (await import("../../../test/estimate-session.fake")).fakeSession,
);

beforeEach(setUp);
afterEach(tearDown);

const draft = () => openWith(InvoicePage, invoice({ status: "draft" }));
const send = () => press(button("Send by email"));
const confirm = () => press(inCheck("Confirm"));
const ways = () => [...(check()?.querySelectorAll('[role="radio"]') ?? [])];
const picked = () =>
  ways()
    .filter((one) => one.getAttribute("aria-checked") === "true")
    .map(words);
const WAYS = ["Not paid yet", "Cash", "Card", "Check", "Zelle", "Venmo"];

describe("send", () => {
  it("Given unsaved changes, when Send by email is pressed, then the draft is saved first and the check shows the saved total; a failed save opens no check", async () => {
    await draft();
    await type("price", "50");

    await send();

    expect(invoiceWrites().map((one) => one.id)).toEqual(["editInvoice"]);
    expect(words(check())).toContain("$480.63");
    await draft();
    await type("price", "50");
    server.answers.editInvoice = offlineFailure;
    await send();
    expect(sentTo("editInvoice")).toHaveLength(1);
    expect(check()).toBeNull();
    expect(field("price").value).toBe("50");
    expect(sentTo("sendInvoice")).toEqual([]);
  });

  it("Given a draft with nothing unsaved, when Send by email is pressed and confirmed, then no `editInvoice` is sent, `sendInvoice` is sent once and the page shows the paper, Unpaid", async () => {
    await draft();
    expect(fields("text")).toHaveLength(3);

    await send();
    await confirm();

    expect(invoiceWrites().map((one) => one.id)).toEqual(["sendInvoice"]);
    expect(badge()).toBe("Unpaid");
    expect(fields("text")).toEqual([]);
    expect(shown()).toContain("Bill to");
    expect(shown()).toContain("Total due");
  });

  it("Given a customer with no email, when the draft shows, then Send by email is off, a line says why, and Save draft works", async () => {
    server.email = null;
    await draft();

    expect(isOff("Send by email")).toBe(true);
    expect(shown()).toMatch(/no email/i);
    await type("note", "New note");
    await press(button("Save draft"));
    expect(sentTo("editInvoice")).toHaveLength(1);
    expect(last().note).toBe("New note");
    expect(isOff("Send by email")).toBe(true);
  });

  it("Given a customer's email that can't be read, when the draft shows, then Send by email is on, and a 422 no_customer_email shows in the check", async () => {
    server.email = null;
    const getCustomer = () => failed(500, "internal_error");
    await openOver(InvoicePage, { getCustomer }, invoice({ status: "draft" }));
    expect(sentTo("getCustomer").length).toBeGreaterThan(0);
    expect(isOff("Send by email")).toBe(false);
    expect(shown()).not.toMatch(/no email/i);

    await send();
    await confirm();

    expect(sentTo("sendInvoice")).toHaveLength(1);
    expect(words(check())).toMatch(/no email/i);
    expect(badge()).toBe("Draft");
  });
});

describe("send as already paid", () => {
  /** What `getJobMoney` answers for a job closed with this method; only that part is read. */
  const paidWith = (paymentMethod: string) => ok({ money: { paymentMethod } });

  it("Given a done job, when Send by email is pressed, then the check asks how it was paid: Not paid yet, Cash, Card, Check, Zelle, Venmo; the job's own payment method is picked when the job answers one, else nothing is, and Send waits for a pick", async () => {
    server.jobStatus = "done";
    await draft();

    await send();

    expect(ways().map(words)).toEqual(WAYS);
    expect(picked()).toEqual([]);
    expect(inCheck("Confirm")?.disabled).toBe(true);
    await pickWay("Card");
    expect(picked()).toEqual(["Card"]);
    expect(inCheck("Confirm")?.disabled).toBe(false);
    expect(invoiceWrites()).toEqual([]);
  });

  it("Given a done job, when its payment method is read, then it is picked and can be changed; while it loads or when it fails nothing is, and Send waits for a pick", async () => {
    server.jobStatus = "done";
    const draftWith = (getJobMoney: () => unknown) =>
      openOver(InvoicePage, { getJobMoney }, invoice({ status: "draft" }));
    await draftWith(() => paidWith("venmo"));
    await send();
    expect(sentTo("getJobMoney")).toEqual([{ params: { jobId: JOB }, query: { businessId: A } }]);
    expect(picked()).toEqual(["Venmo"]);
    expect(inCheck("Confirm")?.disabled).toBe(false);
    await pickWay("Not paid yet");
    expect(picked()).toEqual(["Not paid yet"]);

    const late = held();
    await draftWith(late.answer);
    await send();
    expect(picked()).toEqual([]);
    expect(inCheck("Confirm")?.disabled).toBe(true);
    late.release(paidWith("check"));
    await settle();
    expect(picked()).toEqual(["Check"]);

    await draftWith(() => failed(500, "internal_error"));
    await send();
    expect(picked()).toEqual([]);
    expect(inCheck("Confirm")?.disabled).toBe(true);
  });

  it("Given an open job, when a draft shows, then its payment method is not asked for", async () => {
    await draft();
    expect(sentTo("getJobMoney")).toEqual([]);
  });

  // B570 replaces the B562 line.
  it("Given a send as paid that landed but whose answer got lost, when Confirm is pressed again, then the second sendInvoice has the same Idempotency-Key and body, and the page shows Paid", async () => {
    server.jobStatus = "done";
    await draft();
    let answered = 0;
    server.answers.sendInvoice = (input) => {
      const answer = real("sendInvoice", input);
      answered += 1;
      return answered === 1 ? offlineFailure() : answer;
    };
    await send();
    await pickWay("Card");
    await confirm();
    expect(check()).not.toBeNull();

    await confirm();

    const [first, again, ...more] = sentTo("sendInvoice");
    expect(more).toEqual([]);
    expect(again?.idempotencyKey).toBe(first?.idempotencyKey);
    expect(again?.body).toEqual(first?.body);
    expect(check()).toBeNull();
    expect(badge()).toBe("Paid");
    expect(news()).toMatch(/as paid/i);
    expect(news()).not.toMatch(/changed/i);
  });

  it("Given a send that failed, when it is confirmed again, then the same way keeps its Idempotency-Key and another way gets a new one", async () => {
    server.jobStatus = "done";
    await draft();
    server.answers.sendInvoice = offlineFailure;
    await send();
    await pickWay("Card");
    await confirm();
    await confirm();
    await pickWay("Cash");
    await confirm();

    const [first, again, other] = keysOf("sendInvoice");
    expect(first).toBeTruthy();
    expect(again).toBe(first);
    expect(other).not.toBe(first);
  });

  it("Given an open job, when the check shows, then Not paid yet is picked and can be changed", async () => {
    await draft();

    await send();

    expect(ways().map(words)).toEqual(WAYS);
    expect(picked()).toEqual(["Not paid yet"]);
    expect(inCheck("Confirm")?.disabled).toBe(false);
    await pickWay("Cash");
    expect(picked()).toEqual(["Cash"]);
  });

  it("Given a method is picked, when the send is confirmed, then `sendInvoice` gets that `paymentMethod`, the page shows Paid, and the line says it went out as paid", async () => {
    server.jobStatus = "done";
    await draft();
    await send();
    await pickWay("Zelle");

    await confirm();

    expect(sentTo("sendInvoice").map((one) => one.body)).toEqual([
      { businessId: A, updatedAt: expect.any(String), paymentMethod: "zelle" },
    ]);
    expect(badge()).toBe("Paid");
    expect(words(cardOf("Payment"))).toContain("Zelle");
    expect(news()).toMatch(/as paid/i);
  });

  it("Given Not paid yet, when the send is confirmed, then no `paymentMethod` is sent and the page shows Unpaid", async () => {
    server.jobStatus = "done";
    await draft();
    await send();
    await pickWay("Not paid yet");

    await confirm();

    expect(sentTo("sendInvoice").map((one) => one.body)).toEqual([
      { businessId: A, updatedAt: expect.any(String) },
    ]);
    expect(badge()).toBe("Unpaid");
    expect(news()).not.toMatch(/as paid/i);
  });

  /** The job was closed with Venmo while the page showed it as open. */
  const closeMeanwhile = () => {
    server.jobStatus = "done";
    server.answers.getJobMoney = () => paidWith("venmo");
  };

  it("Given a job closed after the check opened as open, when Not paid yet is confirmed, then nothing is sent and the check asks again with the job's payment method; the next Confirm sends it as paid", async () => {
    await draft();
    await send();
    expect(picked()).toEqual(["Not paid yet"]);
    closeMeanwhile();

    await confirm();

    expect(sentTo("sendInvoice")).toEqual([]);
    expect(picked()).toEqual(["Venmo"]);
    expect(words(check())).toMatch(/job changed/i);
    await confirm();
    expect(sentTo("sendInvoice").map((one) => one.body)).toEqual([
      { businessId: A, updatedAt: expect.any(String), paymentMethod: "venmo" },
    ]);
    expect(badge()).toBe("Paid");
  });

  it("Given Not paid yet was pressed on an open job, when a background read shows it done, then the pick is the job's payment method", async () => {
    await draft();
    await send();
    await pickWay("Cash");
    await pickWay("Not paid yet");
    closeMeanwhile();

    await readAgain();

    expect(picked()).toEqual(["Venmo"]);
  });

  it("Given a done job whose payment method was corrected, or is read only now, when another way is confirmed, then nothing is sent and the check asks again with it", async () => {
    server.jobStatus = "done";
    const firstReads = [() => paidWith("cash"), () => failed(500, "internal_error")];
    for (const getJobMoney of firstReads) {
      await openOver(InvoicePage, { getJobMoney }, invoice({ status: "draft" }));
      await send();
      await pickWay("Not paid yet");
      server.answers.getJobMoney = () => paidWith("card");

      await confirm();

      expect(sentTo("sendInvoice")).toEqual([]);
      expect(picked()).toEqual(["Card"]);
      expect(words(check())).toMatch(/job changed/i);
      // Told so, the person decides.
      await pickWay("Not paid yet");
      await confirm();
      expect(badge()).toBe("Unpaid");
    }
  });

  it("Given Not paid yet picked before a done job's payment method was read, when that lands and the pick is confirmed, then nothing is sent and the check asks again with it", async () => {
    server.jobStatus = "done";
    const late = held();
    await openOver(InvoicePage, { getJobMoney: late.answer }, invoice({ status: "draft" }));
    await send();
    await pickWay("Not paid yet");
    late.release(paidWith("check"));
    await settle();
    expect(picked()).toEqual(["Not paid yet"]);
    server.answers.getJobMoney = () => paidWith("check");

    await confirm();

    expect(sentTo("sendInvoice")).toEqual([]);
    expect(picked()).toEqual(["Check"]);
  });

  it("Given a job canceled after the check opened, when the send is confirmed, then nothing is sent, the check closes and a line says the job is canceled", async () => {
    await draft();
    await send();
    server.jobStatus = "canceled";

    await confirm();

    expect(sentTo("sendInvoice")).toEqual([]);
    expect(check()).toBeNull();
    expect(news()).toMatch(/job is canceled/i);
    expect(button("Send by email")).toBeUndefined();
  });

  it("Given the job, or a payment method read before, can't be read again, when the send is confirmed, then nothing is sent and the check says it didn't go through", async () => {
    for (const route of ["getJobDetail", "getJobMoney"]) {
      server.jobStatus = "done";
      const getJobMoney = () => paidWith("card");
      await openOver(InvoicePage, { getJobMoney }, invoice({ status: "draft" }));
      await send();
      server.answers[route] = offlineFailure;

      await confirm();

      expect([route, sentTo("sendInvoice")]).toEqual([route, []]);
      expect(words(check())).toMatch(/didn.t go through/i);
      server.answers = { getJobMoney };
      await confirm();
      expect([route, sentTo("sendInvoice").length]).toEqual([route, 1]);
    }
  });
});
