// Spec: agent-os/specs/2026-12-23-2230-web-create-invoice (B562), "Changed meanwhile, offline, leaving" and "Permissions".
// The page on a test router with the real AuthGate; markup assumed in test/invoice-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  B,
  browserAsks,
  button,
  change,
  check,
  draftOver,
  EMAIL,
  FULL_OWNER,
  failed,
  fields,
  go,
  goBack,
  goOffline,
  goOnline,
  held,
  inCheck,
  invoice,
  invoiceAsks,
  invoiceReads,
  invoiceUrl,
  invoiceWrites,
  isOff,
  jobWithoutCustomer,
  last,
  link,
  news,
  ok,
  open,
  openOver,
  openWith,
  PAID_AT,
  path,
  press,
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
  type,
  values,
  words,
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

const draft = () => openWith(InvoicePage, invoice({ status: "draft" }));
const save = () => press(button("Save draft"));
const without = (action: string) => ({ [A]: FULL_OWNER.filter((one) => one !== action) });

describe("changed meanwhile, offline, leaving", () => {
  it("Given another person saved the draft after the page read it, when Save draft or Send by email is pressed, then nothing is written, a banner says it changed, the typed text stays, and Show the saved one loads it", async () => {
    for (const action of ["Save draft", "Send by email"]) {
      await draft();
      await type("note", "My words");
      change(last().id, { note: "Their words" });

      await press(button(action));

      // B570: the save is refused and the saved invoice stays.
      expect(invoiceWrites().map((one) => one.id)).toEqual(["editInvoice"]);
      expect(last().note).toBe("Their words");
      expect(check()).toBeNull();
      expect(news()).toMatch(/changed since you opened it/i);
      expect(values("note")).toEqual(["My words"]);
      await press(button("Show the saved one"));
      expect(values("note")).toEqual(["Their words"]);
      expect(isOff("Save draft")).toBe(true);
      expect(invoiceWrites()).toHaveLength(1);
    }
  });

  it("Given nothing typed and a draft another person saved, when Send by email is pressed, then no check opens, the saved one shows and a line says it changed", async () => {
    await draft();
    change(last().id, { note: "Their words" });

    await press(button("Send by email"));

    expect(check()).toBeNull();
    expect(news()).toMatch(/invoice changed/i);
    expect(values("note")).toEqual(["Their words"]);
    await press(button("Send by email"));
    expect(check()).not.toBeNull();
    expect(invoiceWrites()).toEqual([]);
  });

  it("Given typed text on version 2, when See version 1 is refused, then a line says why and the text stays unsaved", async () => {
    const first = invoice();
    const getInvoice = () => failed(404, "not_found");
    await openOver(InvoicePage, { getInvoice }, first, draftOver(first));
    await type("note", "My words");

    await press(button("See version 1"));

    expect(news()).toMatch(/can.t be done any more/i);
    expect(values("note")).toEqual(["My words"]);
    expect(isOff("Save draft")).toBe(false);
  });

  it("Given 409 invoice_frozen, invoice_paid or job_canceled, or 404 not_found, when a save answers it, then the invoice is read again, shows read only as it is now, and one line says why nothing was saved", async () => {
    const cases = [
      [409, "invoice_frozen", () => change(last().id, { status: "sent", sentTo: EMAIL })],
      [
        409,
        "invoice_paid",
        () => change(store.invoices[0]?.id ?? "", { status: "paid", paidAt: PAID_AT }),
      ],
      [
        409,
        "job_canceled",
        () => {
          server.jobStatus = "canceled";
        },
      ],
      [404, "not_found", () => change(last().id, { billTo: null })],
    ] as const;
    const said = new Set<string>();

    for (const [status, code, meanwhile] of cases) {
      server.jobStatus = "accepted";
      const first = invoice();
      await openWith(InvoicePage, first, draftOver(first));
      await type("note", "My words");
      const saidBefore = news();
      // A save reads by itself first: only a read after the refusal counts.
      let readsThen = Number.POSITIVE_INFINITY;
      server.answers.editInvoice = () => {
        meanwhile();
        readsThen = invoiceReads();
        return failed(status, code);
      };

      await save();

      expect([code, sentTo("editInvoice").length]).toEqual([code, 1]);
      expect([code, invoiceReads() > readsThen]).toEqual([code, true]);
      expect([code, fields("text").length]).toEqual([code, 0]);
      expect([code, button("Save draft")]).toEqual([code, undefined]);
      expect(shown()).not.toContain("My words");
      expect([code, news()]).not.toEqual([code, saidBefore]);
      said.add(news());
    }
    // Each refusal has its own words.
    expect(said.size).toBe(cases.length);
  });

  it("Given typed text, when the invoice is read again in the background, then the text stays", async () => {
    await draft();
    await type("note", "My words");
    change(last().id, { note: "Their words" });
    const before = invoiceReads();

    await readAgain();

    expect(invoiceReads()).toBeGreaterThan(before);
    expect(values("note")).toEqual(["My words"]);
    expect(isOff("Save draft")).toBe(false);
  });

  it("Given typed text on version 2, when a background read shows version 1 paid, then version 2 is read only and leaving asks nothing; when it shows version 2 sent, then the text stays and Save draft says it changed", async () => {
    const first = invoice();
    await openWith(InvoicePage, first, draftOver(first));
    await type("note", "My words");
    change(first.id, { status: "paid", paidAt: PAID_AT });
    await readAgain();
    expect(shown()).toContain("Version 2");
    expect(fields("note")).toEqual([]);
    expect(button("Save draft")).toBeUndefined();
    expect(browserAsks()).toBe(false);

    await draft();
    await type("note", "My words");
    change(last().id, { status: "sent", sentTo: EMAIL });
    await readAgain();
    expect(values("note")).toEqual(["My words"]);
    await save();
    expect(sentTo("editInvoice")).toEqual([]);
    expect(news()).toMatch(/changed since you opened it/i);
    await press(button("Show the saved one"));
    expect(fields("note")).toEqual([]);
    expect(button("Resend")).toBeDefined();
  });

  it("Given the browser is offline, when a draft or the create part shows, then typing works and Create invoice, Save draft and Send by email are off; back online they work with the text kept", async () => {
    await draft();
    goOffline();
    await settle();
    await type("note", "Typed offline");
    expect(values("note")).toEqual(["Typed offline"]);
    expect([isOff("Save draft"), isOff("Send by email")]).toEqual([true, true]);
    goOnline();
    await settle();
    expect([isOff("Save draft"), isOff("Send by email")]).toEqual([false, false]);
    await save();
    expect(last().note).toBe("Typed offline");

    await openWith(InvoicePage);
    goOffline();
    await settle();
    expect(isOff("Create invoice")).toBe(true);
    goOnline();
    await settle();
    await press(button("Create invoice"));
    expect(sentTo("createInvoice")).toHaveLength(1);
  });

  it("Given unsaved changes, when the person follows a link, goes back, or closes or reloads the tab, then they are asked first and Keep editing keeps the text; with none, or when the session ends, nothing asks", async () => {
    await draft();
    expect(browserAsks()).toBe(false);
    await type("note", "My words");
    expect(browserAsks()).toBe(true);

    for (const leave of [() => press(link("Jobs")), goBack]) {
      await leave();
      expect(inCheck("Leave without saving")).toBeDefined();
      await press(inCheck("Keep editing"));
      expect(path()).toBe(invoiceUrl());
      expect(values("note")).toEqual(["My words"]);
    }
    await press(link("Jobs"));
    await press(inCheck("Leave without saving"));
    expect(path()).toBe("/jobs");
    expect(invoiceWrites()).toEqual([]);

    await draft();
    await press(link("Jobs"));
    expect(check()).toBeNull();
    expect(path()).toBe("/jobs");

    await draft();
    await type("note", "My words");
    signedIn({ page: "log_in", businesses: {}, userId: null });
    await settle();
    expect(check()).toBeNull();
    expect(path()).toBe("/log-in");
    expect(browserAsks()).toBe(false);
  });
});

describe("permissions", () => {
  it("Given a person with `job.view_all` but no `job.close`, when the drawer or the page shows, then there is no card, the page says no access, and nothing is read or created", async () => {
    signedIn({ businesses: without("job.close") });
    await open(InvoicePage, invoiceUrl(), JobsPage);
    expect(shown()).toMatch(/no access/i);
    expect(button("Create invoice")).toBeUndefined();
    await go("/jobs");
    const row = [...document.querySelectorAll("tbody tr, li")].find((one) =>
      words(one).includes("Sarah Miller"),
    );
    await press(row?.querySelector("button"));
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(shown()).not.toMatch(/invoice/i);
    expect(invoiceAsks()).toEqual([]);

    // The control: who may close jobs is offered it at the same address.
    signedIn({ businesses: { [A]: FULL_OWNER } });
    await openWith(InvoicePage);
    expect(isOff("Create invoice")).toBe(false);
  });

  it("Given a person without `customer.view`, when a draft shows, then no customer is asked for and the form works", async () => {
    signedIn({ businesses: without("customer.view") });
    const answers = { getJobDetail: jobWithoutCustomer };
    await openOver(InvoicePage, answers, invoice({ status: "draft" }));

    await type("note", "New note");
    await save();

    expect(last().note).toBe("New note");
    expect(isOff("Send by email")).toBe(false);
    expect(sentTo("getCustomer")).toEqual([]);
  });

  it("Given 403 on a create or a save, when it answers, then a line says they have no access and no typed text or invoice from before shows once the read is refused too", async () => {
    const refused = () => failed(403, "permission_denied");
    const refuseReads = async () => {
      server.answers = { getJobInvoice: refused, getInvoice: refused };
      await readAgain();
    };
    await openWith(InvoicePage);
    server.answers.createInvoice = refused;
    await press(button("Create invoice"));
    expect(news()).toMatch(/access to do this/i);
    await refuseReads();
    expect(button("Create invoice")).toBeUndefined();

    await draft();
    await type("note", "Private words");
    server.answers.editInvoice = refused;
    await save();
    expect(sentTo("editInvoice")).toHaveLength(1);
    expect(news()).toMatch(/access to do this/i);
    await refuseReads();
    expect(fields("note")).toEqual([]);
    for (const gone of ["Private words", TOTAL, "1031"]) expect(shown()).not.toContain(gone);
  });

  it("Given a job of another business, when the page opens, then it says the job isn't available and there is no Create invoice", async () => {
    // The control: the person's own job at the same address offers it.
    await openWith(InvoicePage);
    expect(button("Create invoice")).toBeDefined();

    await openOver(InvoicePage, { getJobDetail: () => failed(404, "not_found") });

    expect(shown()).toMatch(/job isn.t available/i);
    expect(button("Create invoice")).toBeUndefined();
    expect(invoiceWrites()).toEqual([]);
  });

  it("Given the page's business changes from A to B, when it draws again, then A's draft and typed text are gone, nothing typed for A is sent to B, and a late create or save for A shows nothing on B", async () => {
    const gone = () => failed(404, "not_found");
    const cases = [
      ["editInvoice", "Save draft", [invoice({ status: "draft" })]],
      ["createInvoice", "Create invoice", []],
    ] as const;
    for (const [route, name, versions] of cases) {
      signedIn({ businesses: { [A]: FULL_OWNER } });
      await openWith(InvoicePage, ...versions);
      if (route === "editInvoice") await type("note", "Words for A");
      const late = held();
      server.answers = { [route]: late.answer, getJobDetail: gone, getJobInvoice: gone };
      await press(button(name));
      expect([route, sentTo(route).length]).toEqual([route, 1]);

      signedIn({ businesses: { [B]: FULL_OWNER } });
      await settle();
      late.release(ok({ invoice: invoice({ status: "draft", note: "Words for A" }) }));
      await settle();

      expect(check()).toBeNull();
      expect(fields("note")).toEqual([]);
      for (const old of ["Words for A", "1031", TOTAL]) expect(shown()).not.toContain(old);
      expect(invoiceWrites().filter((one) => one.input.body?.businessId === B)).toEqual([]);
    }
  });
});
