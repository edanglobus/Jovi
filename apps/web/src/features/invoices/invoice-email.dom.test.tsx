// Spec: agent-os/specs/2026-12-23-1930-web-invoice-screens (B336 part 1), "PDF", "Resend" and "Failed email".
// The page on a test router with the real AuthGate; markup assumed in test/invoice-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  address,
  badge,
  bannerOf,
  button,
  cached,
  cardOf,
  change,
  draftOver,
  EMAIL,
  emailBanner,
  FAILED_AT,
  failed,
  go,
  held,
  inBanner,
  invoice,
  invoiceReads,
  invoiceUrl,
  keysOf,
  last,
  linkLeft,
  news,
  offered,
  offlineFailure,
  ok,
  opened,
  openWith,
  PDF_SECRET,
  press,
  pressable,
  readAgain,
  sentTo,
  server,
  settle,
  setUp,
  shown,
  signedIn,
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

describe("PDF", () => {
  it("Given a sent, paid or replaced invoice, when Download PDF is pressed, then `getInvoicePdf` is asked and its link opens once through a hidden link that leaves the page; the link is in no query cache or page URL", async () => {
    for (const status of ["sent", "paid", "replaced"] as const) {
      opened.length = 0;
      await openWith(InvoicePage, invoice({ status }));

      await press(button("Download PDF"));

      expect(sentTo("getInvoicePdf")).toMatchObject([
        { params: { invoiceId: last().id }, query: { businessId: A } },
      ]);
      expect(opened).toEqual([
        { href: expect.stringContaining(PDF_SECRET), hidden: true, newTab: true },
      ]);
      expect(linkLeft()).toBe(false);
      expect(cached()).not.toContain(PDF_SECRET);
      expect(address()).toBe(invoiceUrl());
      expect(document.body.innerHTML).not.toContain(PDF_SECRET);
    }
  });

  it("Given Download PDF pressed a second time, when it runs, then a new link is asked", async () => {
    await openWith(InvoicePage, invoice());
    await press(button("Download PDF"));

    await press(button("Download PDF"));

    expect(sentTo("getInvoicePdf")).toHaveLength(2);
    expect(new Set(opened.map((one) => one.href)).size).toBe(2);
  });

  it("Given 409 pdf_not_ready, 503 storage_unavailable or no network, when Download PDF is pressed, then a line says to try again in a moment and nothing opens", async () => {
    const refusals = [
      () => failed(409, "pdf_not_ready"),
      () => failed(503, "storage_unavailable"),
      offlineFailure,
    ];
    for (const refusal of refusals) {
      await openWith(InvoicePage, invoice());
      server.answers.getInvoicePdf = refusal;

      await press(button("Download PDF"));

      expect(news()).toMatch(/try again in a moment/i);
      expect(opened).toEqual([]);
      expect(badge()).toBe("Unpaid");
      expect(pressable()).toContain("Download PDF");
    }
  });

  it("Given the person leaves the page or the session ends while the link is asked, when it answers, then nothing opens", async () => {
    const leave = [
      () => go("/jobs"),
      async () => signedIn({ page: "log_in", businesses: {}, userId: null }),
    ];
    for (const away of leave) {
      await openWith(InvoicePage, invoice());
      const late = held();
      server.answers.getInvoicePdf = late.answer;
      await press(button("Download PDF"));
      await away();
      await settle();

      late.release(ok({ url: `https://files.example.test/invoice.pdf?${PDF_SECRET}late` }));
      await settle();

      expect(sentTo("getInvoicePdf")).toHaveLength(1);
      expect(opened).toEqual([]);
    }
  });
});

describe("resend", () => {
  it("Given a sent or a paid invoice, when Resend is pressed, then `resendInvoice` is sent once with an Idempotency-Key and a line says it is being emailed again to that address", async () => {
    for (const status of ["sent", "paid"] as const) {
      await openWith(InvoicePage, invoice({ status }));

      await press(button("Resend"));

      expect(sentTo("resendInvoice")).toMatchObject([
        { params: { invoiceId: last().id }, body: { businessId: A } },
      ]);
      expect(keysOf("resendInvoice")[0]).toBeTruthy();
      expect(news()).toMatch(/again/i);
      expect(news()).toContain(EMAIL);
    }
  });

  it("Given a resend that fails on the network, when Try again is pressed, then it sends the same Idempotency-Key; a resend after one that worked has a new key", async () => {
    await openWith(InvoicePage, invoice());
    server.answers.resendInvoice = offlineFailure;
    await press(button("Resend"));
    server.answers = {};

    await press(button("Try again"));
    await press(button("Resend"));

    const [first, again, next, ...more] = keysOf("resendInvoice");
    expect(first).toBeTruthy();
    expect(again).toBe(first);
    expect(next).toBeTruthy();
    expect(next).not.toBe(first);
    expect(more).toEqual([]);
  });

  it("Given a resend that may have worked but whose answer got lost, when Try again is pressed after a new read, then it sends the same Idempotency-Key; a fresh press of Resend after that read has a new one", async () => {
    for (const name of ["Try again", "Resend"]) {
      await openWith(InvoicePage, invoice());
      server.answers.resendInvoice = () => {
        change(last().id, {});
        return offlineFailure();
      };
      await press(button("Resend"));
      server.answers = {};
      await readAgain();

      await press(button(name));

      const [first, next, ...more] = keysOf("resendInvoice");
      expect(first).toBeTruthy();
      expect(next).toBeTruthy();
      expect([name, next === first]).toEqual([name, name === "Try again"]);
      expect(more).toEqual([]);
    }
  });

  it("Given 429 rate_limited, when a resend answers, then a line says too many tries, try again later, and nothing else changes", async () => {
    await openWith(InvoicePage, invoice());
    const before = offered();
    server.answers.resendInvoice = () => failed(429, "rate_limited");

    await press(button("Resend"));

    expect(news()).toMatch(/too many tries.*try again later/i);
    expect(badge()).toBe("Unpaid");
    expect(before).toContain("Resend");
    expect(offered()).toEqual(before);
    expect(sentTo("resendInvoice")).toHaveLength(1);
  });

  it("Given a resend that answers 409 sent_as_paid, then the invoice is read again, a line says its PDF still says paid, and Make a new version is there in place of Resend", async () => {
    await openWith(InvoicePage, invoice());
    // Marked paid and undone by another person since the page read it.
    last().wentOutPaid = true;
    const before = invoiceReads();

    await press(button("Resend"));

    expect(sentTo("resendInvoice")).toHaveLength(1);
    expect(invoiceReads()).toBeGreaterThan(before);
    expect(news()).toMatch(/PDF still says paid/i);
    expect(offered()).toEqual(["Download PDF", "Mark as paid", "Make a new version"]);
  });
});

describe("failed email", () => {
  it("Given a sent or paid invoice with `emailFailedAt`, when the page shows, then a banner says the email didn't go out, with Resend, and History has the time", async () => {
    for (const status of ["sent", "paid"] as const) {
      await openWith(InvoicePage, invoice({ status, emailFailedAt: FAILED_AT }));

      expect(emailBanner()).toBeDefined();
      expect(inBanner("Resend")).toBeDefined();
      expect(words(cardOf("History"))).toMatch(/email.*3:20 PM/i);
    }
  });

  it("Given a failed email, when Resend works, then the banner is gone, as the answer has `emailFailedAt` null", async () => {
    await openWith(InvoicePage, invoice({ emailFailedAt: FAILED_AT }));

    await press(inBanner("Resend"));

    expect(sentTo("resendInvoice")).toHaveLength(1);
    expect(emailBanner()).toBeUndefined();
    expect(words(cardOf("History"))).not.toContain("3:20 PM");
  });

  it("Given a failed email on a `wentOutPaid` invoice, when the banner shows, then it offers Make a new version, not Resend", async () => {
    await openWith(InvoicePage, invoice({ emailFailedAt: FAILED_AT, wentOutPaid: true }));

    expect(inBanner("Make a new version")).toBeDefined();
    expect(button("Resend")).toBeUndefined();
  });

  it("Given a draft version 2 and a failed email on version 1, when the page shows the draft, then the banner names version 1 and opens it", async () => {
    const first = invoice({ emailFailedAt: FAILED_AT });
    await openWith(InvoicePage, first, draftOver(first));
    expect(badge()).toBe("Draft");
    expect(words(emailBanner())).toMatch(/version 1/i);

    await press(emailBanner()?.querySelector("button"));

    expect(badge()).toBe("Unpaid");
    expect(button("See version 2")).toBeDefined();
    expect(shown()).toContain(EMAIL);
  });
});

// B525. Spec: agent-os/specs/2026-12-25-1901-email-waits-for-tomorrow
describe("an email that waits", () => {
  const WAITING = /the email is waiting/i;
  const waiting = { emailWaitsUntil: "2026-12-23T00:01:00.000Z" };

  it('Given a waiting invoice, when its page shows, then a warning banner says "The email is waiting" and has no Resend; the invoice\'s own Resend stays', async () => {
    for (const status of ["sent", "paid"] as const) {
      await openWith(InvoicePage, invoice({ status, ...waiting }));

      const banner = bannerOf(WAITING);

      expect(words(banner)).toMatch(/today.s email limit is reached/i);
      expect(banner?.querySelector("button")).toBeNull();
      expect(emailBanner()).toBeUndefined();
      expect(pressable()).toContain("Resend");
    }
  });

  it("Given a business in Texas and a wait until 00:01 UTC, when the banner shows, then it says 6:01 PM of the day before that UTC day", async () => {
    await openWith(InvoicePage, invoice(waiting));

    expect(words(bannerOf(WAITING))).toMatch(/6:01 PM.*Dec(ember)? 22/);
  });

  it("Given a draft over a version whose email waits, when the page shows, then the banner names that version", async () => {
    const first = invoice(waiting);

    await openWith(InvoicePage, first, draftOver(first));

    expect(badge()).toBe("Draft");
    expect(words(bannerOf(WAITING))).toMatch(/version 1: the email is waiting/i);
  });

  it('Given a waiting invoice, when Resend is pressed and the answer still has the mark, then the line says "The email is already waiting"', async () => {
    await openWith(InvoicePage, invoice(waiting));

    await press(button("Resend"));

    expect(sentTo("resendInvoice")).toHaveLength(1);
    expect(news()).toContain("The email is already waiting");
    expect(news()).not.toMatch(/emailing it again/i);
  });
});
