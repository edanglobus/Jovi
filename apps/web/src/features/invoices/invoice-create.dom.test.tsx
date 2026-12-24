// Spec: agent-os/specs/2026-12-23-2230-web-create-invoice (B562), "Create" and the focus after it.
// The page on a test router with the real AuthGate; markup assumed in test/invoice-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  badge,
  button,
  DESIGN_LINES,
  FULL_OWNER,
  failed,
  fields,
  held,
  host,
  invoice,
  invoiceWrites,
  isOff,
  JOB,
  jobWithoutCustomer,
  keysOf,
  news,
  offlineFailure,
  openOver,
  openWith,
  press,
  pressFocused,
  readAgain,
  real,
  sentTo,
  server,
  settle,
  setUp,
  shown,
  signedIn,
  store,
  TOTAL,
  tearDown,
  values,
  wait,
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

const create = () => press(button("Create invoice"));

describe("create", () => {
  it("Given Create invoice is pressed, when `createInvoice` is sent, then its body holds only the business, once with an Idempotency-Key, and the answer shows as a form with its number, Draft, its items, tax and the API's totals", async () => {
    // Sums that don't add up: the page must show the API's, not its own.
    store.starts = { subtotalCents: 43_401, taxCents: 3582 };
    await openWith(InvoicePage);

    await create();

    expect(sentTo("createInvoice")).toEqual([
      { params: { jobId: JOB }, body: { businessId: A }, idempotencyKey: expect.any(String) },
    ]);
    expect(keysOf("createInvoice")[0]).not.toBe("");
    expect(words(host.querySelector("h1"))).toContain("1031");
    expect(badge()).toBe("Draft");
    expect(values("text")).toEqual(DESIGN_LINES.map((one) => one.text));
    expect(values("quantity")).toEqual(["2", "1", "1"]);
    expect(values("taxPercent")).toEqual(["8.25%"]);
    for (const amount of ["$90.00", "$434.01", "$35.82", TOTAL]) expect(shown()).toContain(amount);
  });

  it("Given Create invoice pressed twice, when the first is still running, then one request is sent", async () => {
    await openWith(InvoicePage);
    const late = held();
    server.answers.createInvoice = late.answer;
    const pressed = button("Create invoice");

    await press(pressed);
    await press(pressed);

    expect(sentTo("createInvoice")).toHaveLength(1);
    late.release(real("createInvoice", {}));
    await settle();
    expect(badge()).toBe("Draft");
    expect(sentTo("createInvoice")).toHaveLength(1);
  });

  it("Given an answer with no lines, when the form shows, then it has one empty item and Send by email is off", async () => {
    store.starts = { lines: [], subtotalCents: 0, taxBasisPoints: 0, taxCents: 0, totalCents: 0 };
    await openWith(InvoicePage);

    await create();

    for (const name of ["text", "quantity", "price"] as const) expect(values(name)).toEqual([""]);
    expect(isOff("Send by email")).toBe(true);
  });

  it("Given a create that fails on the network, when Try again is pressed, then it sends the same Idempotency-Key", async () => {
    await openWith(InvoicePage);
    server.answers.createInvoice = offlineFailure;
    await create();
    server.answers = {};

    await press(button("Try again"));

    const [first, again, ...more] = keysOf("createInvoice");
    expect(first).toBeTruthy();
    expect(again).toBe(first);
    expect(more).toEqual([]);
    expect(badge()).toBe("Draft");
  });

  it("Given a create whose answer got lost, when the invoice is read again, then its draft shows as the form and nothing more is sent", async () => {
    await openWith(InvoicePage);
    server.answers.createInvoice = (input) => {
      real("createInvoice", input);
      return offlineFailure();
    };
    await create();

    await readAgain();

    expect(badge()).toBe("Draft");
    expect(values("text")[0]).toBe("Rekey cylinder");
    expect(button("Try again")).toBeUndefined();
    expect(invoiceWrites()).toHaveLength(1);
  });

  it("Given 409 invoice_exists, when the create answers it, then the invoice is read again and shown, and a line says the job already had one", async () => {
    await openWith(InvoicePage);
    // Another person made and sent it since the page looked.
    store.invoices = [invoice()];

    await create();

    expect(sentTo("createInvoice")).toHaveLength(1);
    expect(badge()).toBe("Unpaid");
    expect(shown()).toContain(TOTAL);
    expect(news()).toMatch(/already ha[ds] (one|an invoice)/i);
  });

  it("Given 409 job_canceled, when the create answers it, then the job is read again, a line says why and there is no Create invoice", async () => {
    await openWith(InvoicePage);
    server.jobStatus = "canceled";
    const before = sentTo("getJobDetail").length;

    await create();

    expect(sentTo("createInvoice")).toHaveLength(1);
    expect(sentTo("getJobDetail").length).toBeGreaterThan(before);
    expect(news()).toMatch(/canceled/i);
    expect(button("Create invoice")).toBeUndefined();
  });

  it("Given 404 not_found, when the create answers it, then all is read again: a job that is gone says it isn't available, else a line says it can't be created", async () => {
    const gone = () => failed(404, "not_found");
    for (const isJobGone of [true, false]) {
      await openWith(InvoicePage);
      server.answers = { createInvoice: gone, ...(isJobGone && { getJobDetail: gone }) };
      const before = [sentTo("getJobDetail").length, sentTo("getJobInvoice").length] as const;

      await create();

      expect(sentTo("getJobDetail").length).toBeGreaterThan(before[0]);
      expect(sentTo("getJobInvoice").length).toBeGreaterThan(before[1]);
      if (isJobGone) {
        expect(shown()).toMatch(/job isn.t available/i);
        expect(button("Create invoice")).toBeUndefined();
      } else {
        expect(news()).toMatch(/can.t be created/i);
      }
    }
  });

  it("Given a canceled job, or an erased customer and a person with `customer.view`, when the page opens with no invoice, then it says why there is none to make and there is no Create invoice", async () => {
    server.jobStatus = "canceled";
    await openWith(InvoicePage);
    expect(shown()).toMatch(/canceled/i);
    expect(button("Create invoice")).toBeUndefined();

    server.jobStatus = "done";
    await openOver(InvoicePage, { getJobDetail: jobWithoutCustomer });
    expect(shown()).toMatch(/erased/i);
    expect(button("Create invoice")).toBeUndefined();

    // The control: without `customer.view` the same answer doesn't mean erased.
    signedIn({ businesses: { [A]: FULL_OWNER.filter((one) => one !== "customer.view") } });
    await openOver(InvoicePage, { getJobDetail: jobWithoutCustomer });
    expect(shown()).not.toMatch(/erased/i);
    expect(isOff("Create invoice")).toBe(false);
  });
});

describe("access", () => {
  it("Given a keyboard, when a create or a new version opens the form, then the focus goes to the page's title", async () => {
    for (const [name, ...versions] of [
      ["Create invoice"],
      ["Make a new version", invoice()],
    ] as const) {
      await openWith(InvoicePage, ...versions);

      await pressFocused(name);
      // The focus moves once the form is drawn.
      await wait(100);

      expect([name, badge()]).toEqual([name, "Draft"]);
      expect(fields("text")).toHaveLength(3);
      expect(document.activeElement).toBe(host.querySelector("h1"));
    }
  });
});
