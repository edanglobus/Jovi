// Spec: agent-os/specs/2026-12-23-1930-web-invoice-screens (B336 part 1), "See an invoice".
// The page on a test router with the real AuthGate; markup assumed in test/invoice-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  badge,
  button,
  cardOf,
  draftOver,
  EMAIL,
  EMAILED_AT,
  host,
  invoice,
  invoiceWrites,
  offered,
  openWith,
  press,
  sentTo,
  setUp,
  shown,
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

const title = () => words(host.querySelector("h1"));
const history = () => words(cardOf("History"));

describe("see an invoice", () => {
  it("Given a sent invoice, when the page opens, then it shows the invoice's own number, Unpaid, the day it was sent and to which address, from, bill to, lines, subtotal, tax, Total due and the note, all from the API's answer", async () => {
    // Sums that don't add up: the page must show the API's, not its own.
    await openWith(InvoicePage, invoice({ subtotalCents: 43_401, taxCents: 3_582 }));

    expect(title()).toContain("1031");
    expect(title()).not.toContain("1042");
    expect(badge()).toBe("Unpaid");
    for (const part of [
      "Dec 22",
      EMAIL,
      "Bright Home Services",
      "100 Congress Ave",
      "Austin, TX 78701",
      "512-555-0100",
      "Sarah Miller",
      "77 Billing Rd, Austin, TX 78701",
      "Rekey cylinder",
      "$45.00",
      "$90.00",
      "Smart lock (Schlage Encode)",
      "Install labor",
      "$434.01",
      "8.25%",
      "$35.82",
      "Total due",
      TOTAL,
      "Thank you for your business.",
    ]) {
      expect(shown()).toContain(part);
    }
  });

  it("Given a tax of 0, no note, no business phone or no address, when the page shows, then that line is left out", async () => {
    await openWith(InvoicePage, invoice());
    expect(shown()).toContain("Tax 8.25%");
    expect(shown()).toContain("Questions?");
    const { from } = invoice();

    await openWith(
      InvoicePage,
      invoice({
        taxBasisPoints: 0,
        taxCents: 0,
        note: null,
        from: { ...from, phone: null, address: null },
        billTo: { name: "Sarah Miller", address: null },
      }),
    );

    expect(shown()).toContain("Bright Home Services");
    expect(shown()).toContain("Sarah Miller");
    for (const gone of [
      /Tax/,
      /Questions\?/,
      /Thank you/,
      /Congress/,
      /Billing Rd/,
      /null|undefined/,
    ]) {
      expect(shown()).not.toMatch(gone);
    }
  });

  it("Given a paid invoice, when the page opens, then it shows Paid, the day and how it was paid, and Total in place of Total due", async () => {
    await openWith(InvoicePage, invoice({ status: "paid", paymentMethod: "check" }));

    expect(badge()).toBe("Paid");
    expect(words(cardOf("Payment"))).toContain("Dec 22");
    expect(words(cardOf("Payment"))).toContain("Check");
    expect(shown()).toContain(TOTAL);
    expect([...host.querySelectorAll("dt")].map(words)).toContain("Total");
    expect(shown()).not.toMatch(/total due/i);
  });

  it("Given an invoice sent at 11:30 PM in the business's time zone, when the page shows, then every day and time is the business's, not the browser's", async () => {
    // Dec 22 in Chicago, Dec 23 in UTC.
    const late = "2026-12-23T05:30:00.000Z";

    await openWith(
      InvoicePage,
      invoice({ status: "paid", createdAt: late, sentAt: late, paidAt: late }),
    );

    expect(history().match(/11:30 PM/g)).toHaveLength(3);
    expect(shown()).toContain("Dec 22");
    expect(shown()).not.toContain("Dec 23");
  });

  it("Given an invoice made from estimate 1007, sent and paid, when History shows, then it lists Paid, Sent by email and Made from estimate E-1007 with their times, newest first; with no estimate it says Made", async () => {
    await openWith(InvoicePage, invoice({ status: "paid", estimateNumber: 1007 }));

    expect(history()).toMatch(
      /Paid.*4:05 PM.*Sent by email.*3:14 PM.*Made from estimate E-1007.*3:12 PM/,
    );
    await openWith(InvoicePage, invoice());
    expect(history()).toMatch(/Sent by email.*3:14 PM.*Made(?! from).*3:12 PM/);
    expect(history()).not.toMatch(/estimate|Paid/);
  });

  it("Given version 2, when See version 1 is pressed, then `getInvoice` is asked for `previousVersionId` and version 1 shows as Replaced with only Download PDF; See version 2 goes back", async () => {
    const first = invoice({ status: "replaced" });
    await openWith(InvoicePage, first, invoice({ version: 2, previousVersionId: first.id }));
    expect(badge()).toBe("Unpaid");
    expect(shown()).toContain("Version 2");

    await press(button("See version 1"));

    expect(sentTo("getInvoice").at(-1)).toMatchObject({
      params: { invoiceId: first.id },
      query: { businessId: A },
    });
    expect(badge()).toBe("Replaced");
    expect(offered()).toEqual(["Download PDF"]);
    await press(button("See version 2"));
    expect(badge()).toBe("Unpaid");
    expect(button("See version 1")).toBeDefined();
  });

  it("Given a draft version 2 over a sent version 1, when the page opens, then the draft shows and a line says version 1 still stands until this one is sent", async () => {
    const first = invoice({ sentAt: EMAILED_AT });

    await openWith(InvoicePage, first, draftOver(first));

    expect(badge()).toBe("Draft");
    expect(shown()).toMatch(/version 1 still stands until this one is sent/i);
  });

  it("Given an invoice of an erased customer, when the page shows, then bill to says the details were erased, and there is no Download PDF, Resend, Make a new version or Send by email", async () => {
    for (const wentOutPaid of [false, true]) {
      await openWith(InvoicePage, invoice({ billTo: null, sentTo: null, wentOutPaid }));

      expect(shown()).toMatch(/details were erased/i);
      expect(offered()).toEqual(["Mark as paid"]);
    }
    await openWith(InvoicePage, invoice({ status: "draft", billTo: null }));

    expect(shown()).toMatch(/details were erased/i);
    expect(offered()).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-23-2230-web-create-invoice (B562), "Create".
  it("Given a job with no invoice, when the page opens, then it says so, says what the invoice starts with and offers Create invoice, and no create call is sent", async () => {
    await openWith(InvoicePage);

    expect(shown()).toMatch(/this job has no invoice yet/i);
    expect(shown()).toMatch(/approved estimate/i);
    expect(shown()).toMatch(/price/i);
    expect(button("Create invoice")?.disabled).toBe(false);
    expect(offered()).toEqual([]);
    expect(invoiceWrites()).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B930).
  it("Given what happened to an invoice, then each line has the color of what it was: blue sent, red failed, green paid, gray made", async () => {
    await openWith(
      InvoicePage,
      invoice({
        status: "paid",
        createdAt: "2026-12-22T21:12:00.000Z",
        sentAt: "2026-12-22T21:14:00.000Z",
        emailFailedAt: "2026-12-22T21:20:00.000Z",
        paidAt: "2026-12-23T15:00:00.000Z",
        paymentMethod: "check",
      }),
    );

    const steps = [...(cardOf("History")?.querySelectorAll<HTMLElement>("li") ?? [])].map(
      (one) => one.dataset.step,
    );
    expect(steps).toEqual(["done", "late", "accepted", "waiting"]);
  });
});
