// Spec: agent-os/specs/2026-12-23-1930-web-invoice-screens (B336 part 1), "Changed meanwhile, offline", "Permissions" and "Small windows and access".
// The page on a test router with the real AuthGate; markup assumed in test/invoice-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  B,
  badge,
  button,
  check,
  FULL_OWNER,
  failed,
  go,
  goOffline,
  goOnline,
  held,
  host,
  inCheck,
  invoice,
  invoiceAsks,
  invoiceReads,
  invoiceUrl,
  invoiceWrites,
  last,
  news,
  offered,
  offlineFailure,
  ok,
  open,
  openWith,
  pickWay,
  press,
  pressable,
  pressFocused,
  readAgain,
  sentTo,
  server,
  settle,
  setUp,
  shown,
  signedIn,
  store,
  TOTAL,
  tearDown,
  wait,
} from "../../../test/invoice-page.fake";
import { JobsPage } from "../jobs";
import { InvoicePage } from ".";

vi.mock("../../api", async () => (await import("../../../test/invoice-page.fake")).fakeApi);
vi.mock(
  "../auth/hooks/use-session",
  async () => (await import("../../../test/estimate-session.fake")).fakeSession,
);

beforeEach(setUp);
afterEach(tearDown);

/** What a sent invoice offers since B562. */
const SENT_OFFERS = ["Download PDF", "Resend", "Mark as paid", "Make a new version"];

describe("changed meanwhile, offline", () => {
  const REFUSALS = [
    ["invoice_paid", "payInvoice", "Mark as paid", {}, "This invoice is already marked paid"],
    [
      "invoice_replaced",
      "payInvoice",
      "Mark as paid",
      {},
      "A newer version was already sent in place of this one",
    ],
    [
      "invoice_draft",
      "payInvoice",
      "Mark as paid",
      {},
      "This invoice is still a draft. Send it first.",
    ],
    [
      "invoice_not_paid",
      "undoInvoicePaid",
      "Undo paid",
      { status: "paid" },
      "This invoice isn't marked paid any more",
    ],
    [
      "invoice_frozen",
      "sendInvoice",
      "Send by email",
      { status: "draft" },
      "This draft was already sent",
    ],
    [
      "job_canceled",
      "sendInvoice",
      "Send by email",
      { status: "draft" },
      "This job is canceled, so there is nothing to bill",
    ],
    [
      "not_newest",
      "reviseInvoice",
      "Make a new version",
      { wentOutPaid: true },
      "There is already a newer version",
    ],
  ] as const;
  it.each(REFUSALS)(
    "Given 409 %s, when an action answers it (%s), then the check closes, the invoice is read again and one line says why it didn't happen",
    async (code, route, action, parts, line) => {
      await openWith(InvoicePage, invoice(parts));
      const saidBefore = news();
      // A send reads by itself first: only a read after the refusal counts.
      let readsThen = Number.POSITIVE_INFINITY;
      server.answers[route] = () => {
        readsThen = invoiceReads();
        return failed(409, code);
      };

      await press(button(action));
      if (route === "payInvoice") await pickWay("Cash");
      // Make a new version asks nothing first.
      if (route !== "reviseInvoice") await press(inCheck("Confirm"));

      expect(check()).toBeNull();
      expect(invoiceReads()).toBeGreaterThan(readsThen);
      expect(news()).not.toBe(saidBefore);
      expect(news()).toContain(line);
    },
  );

  it("Given those refusals, then each has its own words", () => {
    expect(new Set(REFUSALS.map((one) => one[4])).size).toBe(REFUSALS.length);
  });

  it("Given an action is running, when the page shows, then every other action is off", async () => {
    await openWith(InvoicePage, invoice());
    const late = held();
    server.answers.resendInvoice = late.answer;
    expect(pressable()).toEqual(SENT_OFFERS);

    await press(button("Resend"));

    expect(offered()).toEqual(SENT_OFFERS);
    expect(pressable()).toEqual([]);
    late.release(ok({ invoice: last() }));
    await settle();
    expect(pressable()).toEqual(SENT_OFFERS);
  });

  it("Given the browser is offline, when the page shows, then the offline banner is up, the invoice stays and every action is off; back online they work", async () => {
    await openWith(InvoicePage, invoice());

    goOffline();
    await settle();

    expect(shown()).toContain("You're offline");
    expect(shown()).toContain(TOTAL);
    expect(offered()).toEqual(SENT_OFFERS);
    expect(pressable()).toEqual([]);
    goOnline();
    await settle();
    await press(button("Resend"));
    expect(sentTo("resendInvoice")).toHaveLength(1);
  });

  it("Given a later read fails, when the page shows, then the invoice from before stays with a banner that says so and Try again", async () => {
    await openWith(InvoicePage, invoice());
    server.answers = { getJobInvoice: offlineFailure, getInvoice: offlineFailure };

    await readAgain();

    expect(shown()).toContain(TOTAL);
    expect(news()).toMatch(/couldn.t refresh/i);
    server.answers = {};
    await press(button("Try again"));
    expect(shown()).toContain(TOTAL);
    expect(news()).not.toMatch(/couldn.t refresh/i);
  });
});

describe("permissions", () => {
  it('Given a person with no `job.view_all`, when they open the page\'s URL, then they see the "use the phone app" page and no invoice is asked for', async () => {
    signedIn({ page: "use_phone_app", businesses: { [A]: ["job.close"] } });

    await openWith(InvoicePage, invoice());

    expect(shown()).toMatch(/phone app/i);
    expect(invoiceAsks()).toEqual([]);
    // The control: the owner sees it at the same address.
    signedIn({ page: "owner", businesses: { [A]: FULL_OWNER } });
    await openWith(InvoicePage, invoice());
    expect(shown()).toContain(TOTAL);
  });

  it("Given a person with `job.view_all` but no `job.close`, when the drawer or the page shows, then there is no card, the page says no access, and no invoice is asked for", async () => {
    store.invoices = [invoice()];
    signedIn({ businesses: { [A]: FULL_OWNER.filter((one) => one !== "job.close") } });

    await open(InvoicePage, invoiceUrl(), JobsPage);

    expect(shown()).toMatch(/no access/i);
    expect(shown()).not.toContain(TOTAL);
    await go("/jobs");
    const row = [...document.querySelectorAll("tbody tr, li")].find((one) =>
      one.textContent?.includes("Sarah Miller"),
    );
    await press(row?.querySelector("button"));
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(shown()).not.toMatch(/invoice/i);
    expect(invoiceAsks()).toEqual([]);
  });

  it("Given a job id of another business, not a uuid, or one that is gone, when the page opens, then it says the job isn't available", async () => {
    const gone = "0193b6a0-7c00-7000-8000-0000000000ff";
    server.answers.getJobDetail = () => failed(404, "not_found");

    for (const id of [gone, "not-a-uuid"]) {
      server.sent = [];
      await open(InvoicePage, invoiceUrl(id));

      expect(shown()).toMatch(/job (isn.t|is no longer) available/i);
      expect(offered()).toEqual([]);
      // What is no id at all is never sent.
      const asked = server.sent.some((one) => one.input.params?.jobId === id);
      expect([id, asked]).toEqual([id, id === gone]);
    }
  });

  it("Given a 403 on a read after the page showed an invoice, or a job that is gone, when it answers, then the held invoice no longer shows", async () => {
    const refusals: Record<string, () => unknown>[] = [
      { getJobInvoice: () => failed(403, "permission_denied") },
      { getJobInvoice: () => failed(403, "no_business") },
      { getJobDetail: () => failed(403, "permission_denied") },
      { getJobDetail: () => failed(404, "not_found") },
    ];
    for (const answers of refusals) {
      await openWith(InvoicePage, invoice());
      expect(shown()).toContain(TOTAL);
      server.answers = answers;

      await readAgain();

      expect(shown()).not.toContain(TOTAL);
      expect(shown()).not.toContain("Sarah Miller");
      expect(offered()).toEqual([]);
    }
  });

  it("Given a 403 on an undo, when it answers, then the invoice stays Paid and a line says they have no access to do this", async () => {
    for (const code of ["permission_denied", "no_business"]) {
      await openWith(InvoicePage, invoice({ status: "paid" }));
      server.answers.undoInvoicePaid = () => failed(403, code);
      await press(button("Undo paid"));

      await press(inCheck("Confirm"));

      expect(sentTo("undoInvoicePaid")).toHaveLength(1);
      expect(badge()).toBe("Paid");
      expect(shown()).toMatch(/(no|don.t have) access to do this/i);
    }
  });

  it("Given the page's business changes from A to B, when it draws again, then A's invoice and open check are gone, and a late answer for A shows nothing on B", async () => {
    await openWith(InvoicePage, invoice());
    await press(button("Mark as paid"));
    await pickWay("Cash");
    const late = held();
    server.answers.payInvoice = late.answer;
    await press(inCheck("Confirm"));
    expect(check()).not.toBeNull();
    server.answers.getJobDetail = () => failed(404, "not_found");
    server.answers.getJobInvoice = () => failed(404, "not_found");

    signedIn({ businesses: { [B]: FULL_OWNER } });
    await settle();

    expect(check()).toBeNull();
    expect(shown()).not.toContain(TOTAL);
    late.release(ok({ invoice: { ...last(), status: "paid" } }));
    await settle();
    expect(check()).toBeNull();
    expect(shown()).not.toContain(TOTAL);
    expect(shown()).not.toContain("Sarah Miller");
    expect(news()).not.toMatch(/paid/i);
    expect(invoiceWrites().filter((one) => one.input.body?.businessId === B)).toEqual([]);
  });
});

describe("access", () => {
  it("Given a keyboard, when a check closes, then the focus goes back to the button that opened it, or to the page's title when that button is gone; news of an action is in a live region", async () => {
    await openWith(InvoicePage, invoice());
    await pressFocused("Mark as paid");
    await press(inCheck("Cancel"));
    // The check gives the focus back after its frames.
    await wait(100);
    expect(check()).toBeNull();
    expect(document.activeElement).toBe(button("Mark as paid"));

    await pressFocused("Mark as paid");
    await pickWay("Cash");
    await press(inCheck("Confirm"));
    await wait(100);

    expect(button("Mark as paid")).toBeUndefined();
    expect(document.activeElement).toBe(host.querySelector("h1"));
    expect(news()).toMatch(/paid/i);
  });
});
