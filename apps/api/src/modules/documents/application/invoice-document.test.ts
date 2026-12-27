import { paymentMethods, paymentMethodWords, toCents } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { invoiceDocument } from "./invoice-document";
import type { InvoiceToEmail } from "./ports";

const invoice: InvoiceToEmail = {
  number: 1,
  replaced: false,
  canceled: false,
  newerEmail: false,
  issuedOn: "2026-12-22",
  sentAt: "2026-12-22T12:00:00Z",
  sentTo: "customer@example.com",
  business: {
    name: "Test Locks",
    phone: null,
    address: {
      street: "1 Main St",
      unit: null,
      city: "Austin",
      region: "TX",
      postal_code: "78701",
      country: "US",
    },
  },
  customerName: null,
  jobAddress: null,
  lines: [],
  subtotalCents: toCents(100),
  taxBasisPoints: 0,
  taxCents: toCents(0),
  totalCents: toCents(100),
  note: null,
  paidWith: null,
};

describe("invoice Paid line", () => {
  it("given an invoice paid by each method, when its document is made, then the Paid line ends with that method's shared word", () => {
    const marks = paymentMethods.map((method) => ({ on: "2026-12-22", with: method }));

    const lines = marks.map((mark) => invoiceDocument(invoice, mark).status);

    expect(lines).toEqual(
      paymentMethods.map((method) => `Paid Dec 22, 2026 · ${paymentMethodWords[method]}`),
    );
  });
});
