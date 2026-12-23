// Spec: agent-os/specs/2026-12-23-2230-web-create-invoice (B562), "New version".
// The page on a test router with the real AuthGate; markup assumed in test/invoice-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  badge,
  button,
  change,
  check,
  DESIGN_LINES,
  draftOver,
  fields,
  host,
  inCheck,
  invoice,
  invoiceWrites,
  isOff,
  keysOf,
  news,
  offered,
  openWith,
  pickWay,
  press,
  sentTo,
  setUp,
  shown,
  store,
  TOTAL,
  tearDown,
  type,
  values,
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

const NEW_VERSION = "Make a new version";

describe("new version", () => {
  it("Given a sent invoice that is its newest version, when the page shows, then Make a new version is there beside Resend; a paid, a replaced one or one with a newer draft has none", async () => {
    await openWith(InvoicePage, invoice());
    expect(offered()).toEqual(["Download PDF", "Resend", "Mark as paid", NEW_VERSION]);

    await openWith(InvoicePage, invoice({ status: "paid" }));
    expect(button(NEW_VERSION)).toBeUndefined();

    const replaced = invoice({ status: "replaced" });
    await openWith(InvoicePage, replaced, invoice({ version: 2, previousVersionId: replaced.id }));
    await press(button("See version 1"));
    expect(offered()).toEqual(["Download PDF"]);

    const first = invoice();
    await openWith(InvoicePage, first, draftOver(first));
    await press(button("See version 1"));
    expect(offered()).toEqual(["Download PDF", "Resend", "Mark as paid"]);
  });

  it("Given Make a new version is pressed, when `reviseInvoice` answers, then the page shows version 2 as a form with the same number and the copied items, tax and note, and says version 1 still stands until this one is sent", async () => {
    const first = invoice({ note: "Copied words" });
    await openWith(InvoicePage, first);

    await press(button(NEW_VERSION));

    expect(sentTo("reviseInvoice")).toMatchObject([
      { params: { invoiceId: first.id }, body: { businessId: A } },
    ]);
    expect(keysOf("reviseInvoice")[0]).toBeTruthy();
    expect(badge()).toBe("Draft");
    expect(words(host.querySelector("h1"))).toContain("1031");
    expect(shown()).toContain("Version 2");
    expect(values("text")).toEqual(DESIGN_LINES.map((one) => one.text));
    expect(values("taxPercent")).toEqual(["8.25%"]);
    expect(values("note")).toEqual(["Copied words"]);
    expect(shown()).toMatch(/version 1 still stands until this one is sent/i);
  });

  it("Given 409 not_newest, when a new version is asked, then the invoice is read again and a line says there is already a newer one", async () => {
    const first = invoice();
    await openWith(InvoicePage, first);
    // Another person made and sent version 2 since the page read it.
    change(first.id, { status: "replaced" });
    store.invoices.push(invoice({ version: 2, previousVersionId: first.id }));
    const before = sentTo("getJobInvoice").length;

    await press(button(NEW_VERSION));

    expect(sentTo("reviseInvoice")).toHaveLength(1);
    expect(sentTo("getJobInvoice").length).toBeGreaterThan(before);
    expect(news()).toMatch(/already a newer/i);
    expect(shown()).toContain("Version 2");
  });

  it("Given unsaved text on version 2, when See version 1 and then See version 2 are pressed, then the text is still there and unsaved", async () => {
    const first = invoice();
    await openWith(InvoicePage, first, draftOver(first));
    await type("note", "My words");

    await press(button("See version 1"));
    expect(check()).toBeNull();
    expect(badge()).toBe("Unpaid");
    expect(fields("note")).toEqual([]);
    await press(button("See version 2"));

    expect(values("note")).toEqual(["My words"]);
    expect(isOff("Save draft")).toBe(false);
    expect(invoiceWrites()).toEqual([]);
  });

  it("Given version 1 is marked paid while version 2 is a draft, when version 2 shows, then it is read only with no Save draft and no Send by email", async () => {
    const first = invoice();
    await openWith(InvoicePage, first, draftOver(first));
    expect(fields("text")).toHaveLength(3);
    await press(button("See version 1"));
    await press(button("Mark as paid"));
    await pickWay("Cash");
    await press(inCheck("Confirm"));

    await press(button("See version 2"));

    expect(badge()).toBe("Draft");
    expect(shown()).toContain(TOTAL);
    expect(fields("text")).toEqual([]);
    expect(button("Save draft")).toBeUndefined();
    expect(button("Send by email")).toBeUndefined();
  });
});
