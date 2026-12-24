// Spec: agent-os/specs/2026-12-24-0600-invoice-seen-version (B570), "Web invoice page".
// The page on a test router with the real AuthGate; markup assumed in test/invoice-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  badge,
  button,
  change,
  check,
  failed,
  inCheck,
  invoice,
  invoiceReads,
  invoiceWrites,
  keysOf,
  last,
  news,
  offlineFailure,
  openWith,
  press,
  readAgain,
  real,
  sentTo,
  server,
  setUp,
  tearDown,
  type,
  values,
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
const save = () => press(button("Save draft"));
const send = () => press(button("Send by email"));
const confirm = () => press(inCheck("Confirm"));
const savedByAnother = () => change(last().id, { note: "Their words" });
/** Answers as the fake does, and keeps how many reads of the invoice came before and at each call. */
function watched(route: "editInvoice" | "sendInvoice") {
  const reads: number[] = [];
  server.answers[route] = (input) => {
    reads.push(invoiceReads());
    return real(route, input);
  };
  return reads;
}

describe("web invoice page: what the person saw", () => {
  it("Given a draft with typed changes, when it is saved, then editInvoice holds the updatedAt of the draft the text started from, with no read of the invoice before it; the next save holds the updatedAt that save answered", async () => {
    await draft();
    const startedFrom = last().updatedAt;
    const atSave = watched("editInvoice");
    await type("note", "My words");
    const before = invoiceReads();

    await save();
    const answered = last().updatedAt;
    await type("note", "More words");
    const between = invoiceReads();
    await save();

    expect(sentTo("editInvoice").map((one) => one.body?.updatedAt)).toEqual([
      startedFrom,
      answered,
    ]);
    expect(answered).not.toBe(startedFrom);
    expect(atSave).toEqual([before, between]);
  });

  it("Given the check of a send is confirmed, when it is sent, then sendInvoice holds the updatedAt of the invoice that the check showed, with no read of the invoice before it", async () => {
    await draft();
    const showed = last().updatedAt;
    const atSend = watched("sendInvoice");
    await send();
    const before = invoiceReads();

    await confirm();

    expect(sentTo("sendInvoice").map((one) => one.body?.updatedAt)).toEqual([showed]);
    expect(atSend).toEqual([before]);
    expect(badge()).toBe("Unpaid");
  });

  it("Given typed text and a draft another person saved, when a save answers 409 invoice_changed, then the draft is read once, the typed text stays, a banner says it changed since it was opened, and Show the saved one loads it", async () => {
    await draft();
    await type("note", "My words");
    savedByAnother();
    const atSave = watched("editInvoice");

    await save();

    expect(sentTo("editInvoice")).toHaveLength(1);
    expect(invoiceReads()).toBe((atSave[0] ?? 0) + 1);
    expect(values("note")).toEqual(["My words"]);
    expect(news()).toMatch(/changed since you opened it/i);
    await press(button("Show the saved one"));
    expect(values("note")).toEqual(["Their words"]);
    expect(last().note).toBe("Their words");
  });

  it("Given typed text and a draft another person saved, when Send by email is pressed, then its save answers 409 invoice_changed, no check opens and no sendInvoice is sent", async () => {
    await draft();
    await type("note", "My words");
    savedByAnother();
    const answered: unknown[] = [];
    server.answers.editInvoice = (input) => {
      answered.push(real("editInvoice", input));
      return answered.at(-1);
    };

    await send();

    expect(answered).toEqual([failed(409, "invoice_changed")]);
    expect(check()).toBeNull();
    expect(sentTo("sendInvoice")).toEqual([]);
    expect(values("note")).toEqual(["My words"]);
    expect(news()).toMatch(/changed since you opened it/i);
  });

  it("Given a draft another person saved while the check was open, when a send answers 409 invoice_changed, then the check closes, the invoice is read again and a line says it changed; nothing is sent by itself", async () => {
    await draft();
    await send();
    savedByAnother();
    const atSend = watched("sendInvoice");

    await confirm();

    expect(sentTo("sendInvoice")).toHaveLength(1);
    expect(check()).toBeNull();
    expect(invoiceReads()).toBeGreaterThan(atSend[0] ?? Number.POSITIVE_INFINITY);
    expect(news()).toMatch(/invoice changed/i);
    expect(values("note")).toEqual(["Their words"]);
    expect(badge()).toBe("Draft");
    expect(invoiceWrites().map((one) => one.id)).toEqual(["sendInvoice"]);
  });

  it("Given a read that fails after a save answered 409 invoice_changed, when Try again is pressed, then the typed text is still there and nothing another person saved is lost", async () => {
    await draft();
    await type("note", "My words");
    savedByAnother();
    server.answers.getInvoice = offlineFailure;
    await save();
    expect(sentTo("editInvoice")).toHaveLength(1);
    server.answers = {};

    await press(button("Try again"));

    expect(values("note")).toEqual(["My words"]);
    expect(last().note).toBe("Their words");
    expect(news()).toMatch(/changed since you opened it/i);
  });

  it("Given typed text, when a background read already showed a newer draft, then Save draft sends nothing and says it changed", async () => {
    await draft();
    await type("note", "My words");
    savedByAnother();
    await readAgain();
    const before = invoiceReads();

    await save();

    expect(invoiceWrites()).toEqual([]);
    // The page decides from the copy it holds: not even a read is asked.
    expect(invoiceReads()).toBe(before);
    expect(values("note")).toEqual(["My words"]);
    expect(news()).toMatch(/changed since you opened it/i);
  });

  it("Given a send that failed with no answer and a draft saved since, when it is sent again from a new check, then it has a new Idempotency-Key", async () => {
    await draft();
    await send();
    server.answers.sendInvoice = offlineFailure;
    await confirm();
    await press(inCheck("Cancel"));
    server.answers = {};
    savedByAnother();
    await readAgain();

    await send();
    await confirm();

    const [first, next, ...more] = keysOf("sendInvoice");
    expect(first).toBeTruthy();
    expect(next).toBeTruthy();
    expect(next).not.toBe(first);
    expect(more).toEqual([]);
    expect(badge()).toBe("Unpaid");
  });
});
