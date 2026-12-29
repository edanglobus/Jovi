// Spec: agent-os/specs/2026-12-23-1930-web-invoice-screens (B336 part 1), "Mark as paid and undo" and "Went out paid".
// The page on a test router with the real AuthGate; markup assumed in test/invoice-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  badge,
  button,
  cardOf,
  change,
  check,
  draftOver,
  failed,
  held,
  inCheck,
  invoice,
  invoiceWrites,
  keysOf,
  last,
  news,
  OWNER,
  offered,
  offlineFailure,
  ok,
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
  signedIn,
  TOTAL,
  tearDown,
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

const WAYS = ["Cash", "Card", "Check", "Zelle", "Venmo"];
const paid = () => invoice({ status: "paid" });

describe("mark as paid and undo", () => {
  it.each(WAYS)(
    "Given an unpaid invoice, when Mark as paid is pressed, then a check shows the number and total, says it charges nothing and changes no split, and Confirm is off until %s is picked; nothing is sent before Confirm",
    async (way) => {
      await openWith(InvoicePage, invoice());

      await press(button("Mark as paid"));

      expect(words(check())).toContain("1031");
      expect(words(check())).toContain(TOTAL);
      expect(words(check())).toMatch(/charges nothing/i);
      expect(words(check())).toMatch(/split/i);
      expect(inCheck("Confirm")?.disabled).toBe(true);
      await pickWay(way);
      expect(inCheck("Confirm")?.disabled).toBe(false);
      expect(invoiceWrites()).toEqual([]);
    },
  );

  it("Given the check is confirmed, when `payInvoice` answers, then the body holds the way picked and the page shows Paid with it", async () => {
    await openWith(InvoicePage, invoice());
    await press(button("Mark as paid"));
    await pickWay("Zelle");

    await press(inCheck("Confirm"));

    expect(sentTo("payInvoice")).toMatchObject([
      { params: { invoiceId: last().id }, body: { businessId: A, paymentMethod: "zelle" } },
    ]);
    expect(keysOf("payInvoice")[0]).toBeTruthy();
    expect(check()).toBeNull();
    expect(badge()).toBe("Paid");
    expect(words(cardOf("Payment"))).toContain("Zelle");
  });

  // Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
  it("Given a job closed as not paid, when its invoice is marked paid here, then the check says to do it on the job", async () => {
    await openWith(InvoicePage, invoice());
    server.answers.payInvoice = () => failed(409, "job_not_paid");
    await press(button("Mark as paid"));
    await pickWay("Cash");
    await press(inCheck("Confirm"));

    expect(words(check())).toContain("Press Mark paid on the job, and its invoice is paid too.");
    expect(badge()).toBe("Unpaid");
  });

  it("Given Confirm pressed twice, when the first is still running, then one request is sent", async () => {
    await openWith(InvoicePage, invoice());
    await press(button("Mark as paid"));
    await pickWay("Cash");
    const late = held();
    server.answers.payInvoice = late.answer;
    const confirm = inCheck("Confirm");

    await press(confirm);
    await press(confirm);

    expect(sentTo("payInvoice")).toHaveLength(1);
    late.release(real("payInvoice", sentTo("payInvoice")[0] ?? {}));
    await settle();
    expect(badge()).toBe("Paid");
    expect(sentTo("payInvoice")).toHaveLength(1);
  });

  it("Given a paid invoice and a person with `job.change_amount_after_close`, when Undo paid is pressed and confirmed, then `undoInvoicePaid` is sent and the page shows Unpaid; Cancel sends nothing", async () => {
    await openWith(InvoicePage, paid());
    await press(button("Undo paid"));
    expect(check()).not.toBeNull();
    await press(inCheck("Cancel"));
    expect(check()).toBeNull();
    expect(invoiceWrites()).toEqual([]);

    await press(button("Undo paid"));
    await press(inCheck("Confirm"));

    expect(sentTo("undoInvoicePaid")).toMatchObject([
      { params: { invoiceId: last().id }, body: { businessId: A } },
    ]);
    expect(badge()).toBe("Unpaid");
    expect(offered()).toContain("Mark as paid");
  });

  it("Given a person without `job.change_amount_after_close`, when a paid invoice shows, then there is no Undo paid", async () => {
    signedIn({ businesses: { [A]: OWNER } });

    await openWith(InvoicePage, paid());

    expect(badge()).toBe("Paid");
    expect(offered()).toEqual(["Download PDF", "Resend"]);
  });

  it("Given version 1 paid with a draft version 2, when it is undone, then the page stays on version 1, Unpaid, with See version 2", async () => {
    const first = paid();
    await openWith(InvoicePage, first, draftOver(first));
    expect(badge()).toBe("Paid");

    await press(button("Undo paid"));
    await press(inCheck("Confirm"));

    expect(badge()).toBe("Unpaid");
    expect(button("See version 2")).toBeDefined();
    await press(button("See version 2"));
    expect(badge()).toBe("Draft");
  });

  it("Given a mark or an undo that fails on the network, when it answers, then the check stays open and says so, and Confirm again sends the same Idempotency-Key", async () => {
    const cases = [
      ["payInvoice", "Mark as paid", invoice, "Paid"],
      ["undoInvoicePaid", "Undo paid", paid, "Unpaid"],
    ] as const;
    for (const [route, action, make, after] of cases) {
      await openWith(InvoicePage, make());
      await press(button(action));
      if (route === "payInvoice") await pickWay("Cash");
      server.answers[route] = offlineFailure;

      await press(inCheck("Confirm"));

      expect(words(check())).toMatch(/didn.t go through/i);
      server.answers = {};
      await press(inCheck("Confirm"));
      const [first, again, ...more] = keysOf(route);
      expect(first).toBeTruthy();
      expect(again).toBe(first);
      expect(more).toEqual([]);
      expect(badge()).toBe(after);
    }
  });

  it("Given a mark whose answer got lost, when it was undone elsewhere and the invoice is marked paid the same way again, then it has a new Idempotency-Key and the page shows Paid", async () => {
    await openWith(InvoicePage, invoice());
    const markByCash = async () => {
      await press(button("Mark as paid"));
      await pickWay("Cash");
      await press(inCheck("Confirm"));
    };
    server.answers.payInvoice = offlineFailure;
    await markByCash();
    await press(inCheck("Cancel"));
    server.answers = {};
    // It landed, and someone undid it: unpaid as before, but changed.
    change(last().id, {});
    await readAgain();

    await markByCash();

    const [first, next, ...more] = keysOf("payInvoice");
    expect(first).toBeTruthy();
    expect(next).toBeTruthy();
    expect(next).not.toBe(first);
    expect(more).toEqual([]);
    expect(badge()).toBe("Paid");
  });
});

// Spec: agent-os/specs/2026-12-23-2230-web-create-invoice (B562), "Mark as paid".
describe("mark as paid, undone meanwhile", () => {
  it("Given a mark as paid whose answer comes back unpaid, when it shows, then no line says it is marked paid, and one says it isn't marked paid any more", async () => {
    await openWith(InvoicePage, invoice());
    // A repeat answers the invoice as it is now: someone undid it.
    server.answers.payInvoice = () => ok({ invoice: change(last().id, {}) });
    await press(button("Mark as paid"));
    await pickWay("Cash");

    await press(inCheck("Confirm"));

    expect(badge()).toBe("Unpaid");
    expect(news()).not.toMatch(/is marked paid/i);
    expect(news()).toMatch(/isn.t marked paid any more/i);
  });
});

describe("went out paid", () => {
  const wentOutPaid = () => invoice({ wentOutPaid: true });
  const draft = async (parts = {}) => {
    await openWith(InvoicePage, invoice({ status: "draft", ...parts }));
  };

  it("Given a `wentOutPaid` invoice, when the page shows, then a line says its PDF still says paid, Make a new version is there and Resend is not", async () => {
    await openWith(InvoicePage, wentOutPaid());

    expect(shown()).toMatch(/PDF still says paid/i);
    expect(offered()).toEqual(["Download PDF", "Mark as paid", "Make a new version"]);
  });

  it("Given Make a new version is pressed, when `reviseInvoice` answers, then the page shows the draft with the same number, Version 2 and Send by email", async () => {
    const first = wentOutPaid();
    await openWith(InvoicePage, first);

    await press(button("Make a new version"));

    expect(sentTo("reviseInvoice")).toMatchObject([
      { params: { invoiceId: first.id }, body: { businessId: A } },
    ]);
    expect(keysOf("reviseInvoice")[0]).toBeTruthy();
    expect(badge()).toBe("Draft");
    expect(shown()).toContain("1031");
    expect(shown()).toContain("Version 2");
    expect(offered()).toEqual(["Send by email"]);
  });

  it("Given a draft, when Send by email is pressed, then a check shows the number and total and says it can't be changed after; Confirm sends `sendInvoice` without a payment method, and the page shows Unpaid and the day it was sent", async () => {
    await draft();

    await press(button("Send by email"));

    expect(words(check())).toContain("1031");
    expect(words(check())).toContain(TOTAL);
    expect(words(check())).toMatch(/can.t be changed/i);
    expect(invoiceWrites()).toEqual([]);
    await press(inCheck("Confirm"));
    expect(sentTo("sendInvoice").map((one) => one.body)).toEqual([
      { businessId: A, updatedAt: expect.any(String) },
    ]);
    expect(keysOf("sendInvoice")[0]).toBeTruthy();
    expect(check()).toBeNull();
    expect(badge()).toBe("Unpaid");
    expect(shown()).toContain("Dec 22");
  });

  it("Given a draft that changed since it was read, when Send is confirmed, then nothing is sent, the new one shows and a line asks to check it", async () => {
    await draft();
    await press(button("Send by email"));
    change(last().id, { note: "Changed by another person", totalCents: 50_000 });

    await press(inCheck("Confirm"));

    // B570: the send is refused and the saved invoice stays.
    expect(sentTo("sendInvoice")).toHaveLength(1);
    expect(last()).toMatchObject({ status: "draft", note: "Changed by another person" });
    expect(check()).toBeNull();
    expect(badge()).toBe("Draft");
    expect(shown()).toContain("$500.00");
    expect(shown()).toContain("Changed by another person");
    expect(news()).toMatch(/check/i);
  });

  it("Given 422 no_customer_email, no_business_address, no_lines or 429 rate_limited on a send, when it answers, then the check stays open, says which, and it stays a draft", async () => {
    const cases = [
      [422, "no_customer_email", /no email/i],
      [422, "no_business_address", /business address/i],
      [422, "no_lines", /no (items|lines)/i],
      [429, "rate_limited", /too many tries/i],
    ] as const;
    for (const [status, code, says] of cases) {
      await draft();
      await press(button("Send by email"));
      server.answers.sendInvoice = () => failed(status, code);

      await press(inCheck("Confirm"));

      expect(sentTo("sendInvoice")).toHaveLength(1);
      expect(words(check())).toMatch(says);
      expect(badge()).toBe("Draft");
    }
  });

  it("Given a draft with no lines, when it shows, then Send by email is off", async () => {
    await draft({ lines: [], subtotalCents: 0, taxCents: 0, totalCents: 0 });

    expect(button("Send by email")?.disabled).toBe(true);
    await draft();
    expect(button("Send by email")?.disabled).toBe(false);
  });
});
