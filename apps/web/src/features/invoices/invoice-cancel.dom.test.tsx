// Spec: agent-os/specs/2026-12-26-1400-cancel-invoice (B591), "Web invoice page".
// The page on a test router with the real AuthGate; markup assumed in test/invoice-page.fake.tsx.
import type { Invoice } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  badge,
  browserAsks,
  button,
  CANCELED_AT,
  canceledInvoice,
  cancelOffers,
  cardOf,
  change,
  check,
  client,
  draftOver,
  FULL_OWNER,
  failed,
  go,
  goBack,
  goOffline,
  goOnline,
  host,
  inCheck,
  invoice,
  invoiceReads,
  invoiceUrl,
  invoiceWrites,
  isOff,
  jobWithoutCustomer,
  keysOf,
  last,
  named,
  news,
  OWNER,
  offered,
  offlineFailure,
  ok,
  open,
  openOver,
  openWith,
  PAID_AT,
  path,
  pickWay,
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
  type,
  values,
  wait,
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

const CANCEL = "Cancel invoice";
const DELETE = "Delete draft";
const title = () => host.querySelector("h1");
/** Presses the page's button, then the one of the same words in the check. */
async function pressAndConfirm(name: string) {
  await pressFocused(name);
  await press(inCheck(name));
  // The focus moves once the page is drawn.
  await wait(100);
}

describe("cancel an invoice", () => {
  it("Given an unpaid invoice and a person with `job.change_amount_after_close`, when Cancel invoice is pressed, then a check shows its number and total and says nobody is emailed and no money moves; Keep invoice sends nothing", async () => {
    await openWith(InvoicePage, invoice());

    await press(button(CANCEL));

    const said = words(check());
    expect(said).toContain("1031");
    expect(said).toContain(TOTAL);
    expect(said).toMatch(/nobody is emailed/i);
    expect(said).toMatch(/no money moves/i);
    expect(inCheck(CANCEL)).toBeDefined();
    // "Cancel" alone would mean two things here.
    expect(inCheck("Cancel")).toBeUndefined();
    await press(inCheck("Keep invoice"));
    expect(check()).toBeNull();
    expect(badge()).toBe("Unpaid");
    expect(invoiceWrites()).toEqual([]);
  });

  it("Given that check, when Cancel invoice is confirmed, then `cancelInvoice` holds the `updatedAt` the page showed, and the page shows Canceled, no Resend, Mark as paid or new version, and reads the lists again", async () => {
    const unpaid = invoice();
    await openWith(InvoicePage, unpaid);
    const list = ["jobs", "some list", A];
    client.setQueryData(list, []);

    await pressAndConfirm(CANCEL);

    expect(sentTo("cancelInvoice")).toEqual([
      {
        params: { invoiceId: unpaid.id },
        body: { businessId: A, updatedAt: unpaid.updatedAt },
        idempotencyKey: expect.any(String),
      },
    ]);
    expect(keysOf("cancelInvoice")[0]).not.toBe("");
    expect(check()).toBeNull();
    expect(badge()).toBe("Canceled");
    expect(offered()).toEqual(["Download PDF"]);
    expect(cancelOffers()).toEqual([]);
    expect(client.getQueryState(list)?.isInvalidated).toBe(true);
  });

  it("Given a cancel with no answer, when it is confirmed again in the same check, then it has the same Idempotency-Key and the page shows Canceled", async () => {
    await openWith(InvoicePage, invoice());
    await press(button(CANCEL));
    // It lands, and only its answer gets lost.
    server.answers.cancelInvoice = (input) => {
      real("cancelInvoice", input);
      return offlineFailure();
    };
    await press(inCheck(CANCEL));
    expect(words(check())).toMatch(/didn.t go through/i);
    server.answers = {};

    await press(inCheck(CANCEL));

    const [first, again, ...more] = keysOf("cancelInvoice");
    expect(first).toBeTruthy();
    expect(again).toBe(first);
    expect(more).toEqual([]);
    expect(check()).toBeNull();
    expect(badge()).toBe("Canceled");
  });

  it("Given a cancel that answers 409 invoice_paid, invoice_canceled, invoice_changed or not_newest, or 404, when it lands, then the check closes, a line says why and the invoice is read again", async () => {
    /** What another person did since the page read it; the fake API then refuses as the real one. */
    const meanwhile: [string, (one: Invoice) => void, string][] = [
      [
        "invoice_paid",
        (one) => change(one.id, { status: "paid", paidAt: PAID_AT, paymentMethod: "cash" }),
        "Paid",
      ],
      [
        "invoice_canceled",
        (one) => change(one.id, { status: "replaced", canceledAt: CANCELED_AT }),
        "Canceled",
      ],
      ["invoice_changed", (one) => change(one.id, {}), "Unpaid"],
      ["not_newest", (one) => store.invoices.push(draftOver(one)), "Draft"],
    ];
    const said = new Set<string>();
    for (const [code, happens, after] of meanwhile) {
      await openWith(InvoicePage, invoice());
      await press(button(CANCEL));
      happens(last());
      const reads = invoiceReads();

      await press(inCheck(CANCEL));

      expect([code, sentTo("cancelInvoice").length]).toEqual([code, 1]);
      expect([code, check()]).toEqual([code, null]);
      expect([code, news()]).not.toEqual([code, ""]);
      // The same words after a send and a cancel: nothing here is about sending.
      expect([code, news()]).not.toEqual([code, expect.stringMatching(/send/i)]);
      expect([code, invoiceReads() > reads]).toEqual([code, true]);
      // A newer draft may show at once, or the version that was pressed with a way to it.
      if (code !== "not_newest") expect([code, badge()]).toEqual([code, after]);
      said.add(news());
    }
    // 404: another person deleted the job's only draft.
    await openWith(InvoicePage, invoice({ status: "draft" }));
    await press(button(DELETE));
    store.invoices = [];
    await press(inCheck(DELETE));
    expect(check()).toBeNull();
    expect(news()).not.toBe("");
    expect(shown()).toMatch(/this job has no invoice yet/i);
    said.add(news());
    // Each refusal has its own words.
    expect(said.size).toBe(meanwhile.length + 1);
  });
});

describe("delete a draft", () => {
  it("Given a draft, when Delete draft is confirmed, then the page shows the version it fixed with a line that the draft is deleted, or, when there is none, that this job has no invoice yet, with Create invoice; the focus goes to the title", async () => {
    const first = invoice();
    const draft = draftOver(first);
    await openWith(InvoicePage, first, draft);
    await press(button(DELETE));
    expect(words(check())).toContain("1031");
    await press(inCheck("Keep draft"));
    expect(check()).toBeNull();
    expect(invoiceWrites()).toEqual([]);

    await pressAndConfirm(DELETE);

    expect(sentTo("cancelInvoice")).toMatchObject([
      { params: { invoiceId: draft.id }, body: { businessId: A, updatedAt: draft.updatedAt } },
    ]);
    expect(check()).toBeNull();
    expect(badge()).toBe("Unpaid");
    expect(news()).toMatch(/draft (is|was) deleted/i);
    expect(button("See version 2")).toBeUndefined();
    expect(document.activeElement).toBe(title());

    await openWith(InvoicePage, invoice({ status: "draft" }));
    await pressAndConfirm(DELETE);

    expect(check()).toBeNull();
    expect(shown()).toMatch(/this job has no invoice yet/i);
    expect(isOff("Create invoice")).toBe(false);
    expect(title()).not.toBeNull();
    expect(document.activeElement).toBe(title());
  });

  it("Given a draft of a new invoice after a canceled one, when it is deleted, then the page shows the canceled one and Create invoice", async () => {
    await openWith(InvoicePage, canceledInvoice(), invoice({ status: "draft", number: 1032 }));

    await pressAndConfirm(DELETE);

    expect(badge()).toBe("Canceled");
    expect(words(title())).toContain("1031");
    expect(news()).toMatch(/draft (is|was) deleted/i);
    expect(isOff("Create invoice")).toBe(false);
    expect(document.activeElement).toBe(title());
  });

  it("Given a draft of a canceled job, which can't be edited, when the page opens, then it can still be deleted", async () => {
    server.jobStatus = "canceled";
    await openWith(InvoicePage, invoice({ status: "draft" }));
    expect(cancelOffers()).toEqual([DELETE]);

    await pressAndConfirm(DELETE);

    expect(shown()).toMatch(/this job has no invoice yet/i);
    expect(button("Create invoice")).toBeUndefined();
  });

  it("Given a draft with typed changes, when Delete draft is pressed, then the check says unsaved changes go too, and after it the page asks nothing about leaving", async () => {
    const first = invoice();
    await openWith(InvoicePage, first, draftOver(first));
    await press(button(DELETE));
    expect(words(check())).not.toMatch(/unsaved/i);
    await press(inCheck("Keep draft"));
    await type("note", "My words");
    expect(browserAsks()).toBe(true);

    await press(button(DELETE));

    expect(words(check())).toMatch(/unsaved changes/i);
    await press(inCheck(DELETE));
    expect(badge()).toBe("Unpaid");
    expect(shown()).not.toContain("My words");
    expect(browserAsks()).toBe(false);
    await goBack();
    expect(check()).toBeNull();
    expect(path()).toBe("/");
  });
});

describe("a refused delete", () => {
  it("Given a draft with typed changes that another person saved, when Delete draft answers 409 invoice_changed, then the typed text stays, a banner says it changed, and Show the saved one loads theirs", async () => {
    await openWith(InvoicePage, invoice({ status: "draft" }));
    await type("note", "My words");
    await press(button(DELETE));
    change(last().id, { note: "Their words" });

    await press(inCheck(DELETE));

    expect(sentTo("cancelInvoice")).toHaveLength(1);
    expect(check()).toBeNull();
    expect(values("note")).toEqual(["My words"]);
    expect(news()).toMatch(/changed since you opened it/i);
    await press(button("Show the saved one"));
    expect(values("note")).toEqual(["Their words"]);
    // It holds the saved time now, so it goes.
    await pressAndConfirm(DELETE);
    expect(shown()).toMatch(/this job has no invoice yet/i);
  });

  it("Given a refused delete and then another action, when a later read finds no invoice, then the old refusal does not show again", async () => {
    await openWith(InvoicePage, invoice({ status: "draft" }));
    await press(button(DELETE));
    change(last().id, {});
    await press(inCheck(DELETE));
    expect(news()).toMatch(/invoice changed/i);
    await type("note", "My words");
    await press(button("Save draft"));
    expect(last().note).toBe("My words");
    store.invoices = [];

    await readAgain();

    expect(shown()).toMatch(/this job has no invoice yet/i);
    expect(news()).toBe("");
  });

  it("Given the job's only draft, when another person deleted it first, then the page says the draft was already deleted, not that an invoice shows", async () => {
    for (const code of ["not_found", "invoice_changed"]) {
      await openWith(InvoicePage, invoice({ status: "draft" }));
      await press(button(DELETE));
      server.answers.cancelInvoice = () => {
        store.invoices = [];
        return failed(code === "not_found" ? 404 : 409, code);
      };

      await press(inCheck(DELETE));

      expect(shown()).toMatch(/this job has no invoice yet/i);
      expect([code, news()]).toEqual([code, "This draft was already deleted"]);
      server.answers = {};
    }
  });
});

describe("who and what can be canceled", () => {
  it("Given a paid or replaced version, an unpaid one with a newer draft, or a person without `job.change_amount_after_close`, when the page opens, then neither button is there", async () => {
    // The control: the same person, on what can be canceled or deleted.
    await openWith(InvoicePage, invoice());
    expect(cancelOffers()).toEqual([CANCEL]);
    const first = invoice();
    await openWith(InvoicePage, first, draftOver(first));
    expect(cancelOffers()).toEqual([DELETE]);

    await press(button("See version 1"));
    expect([badge(), cancelOffers()]).toEqual(["Unpaid", []]);

    await openWith(InvoicePage, invoice({ status: "paid" }));
    expect([badge(), cancelOffers()]).toEqual(["Paid", []]);

    const replaced = invoice({ status: "replaced" });
    await openWith(InvoicePage, replaced, invoice({ version: 2, previousVersionId: replaced.id }));
    await press(button("See version 1"));
    expect([badge(), cancelOffers()]).toEqual(["Replaced", []]);

    signedIn({ businesses: { [A]: OWNER } });
    for (const [status, word] of [
      ["sent", "Unpaid"],
      ["draft", "Draft"],
    ] as const) {
      await openWith(InvoicePage, invoice({ status }));
      expect([badge(), cancelOffers()]).toEqual([word, []]);
    }
  });

  it("Given no network, when the page shows, then both buttons are off", async () => {
    for (const [name, status] of [
      [CANCEL, "sent"],
      [DELETE, "draft"],
    ] as const) {
      await openWith(InvoicePage, invoice({ status }));
      const online = isOff(name);

      goOffline();
      await settle();

      expect([name, online, isOff(name)]).toEqual([name, false, true]);
      goOnline();
      await settle();
    }
  });
});

describe("a canceled invoice", () => {
  it('Given a canceled invoice, when the page opens, then it shows Canceled, its total without "due", when it was canceled, Download PDF and Create invoice; on a canceled job or for an erased customer there is no Create invoice', async () => {
    await openWith(InvoicePage, canceledInvoice());

    expect(badge()).toBe("Canceled");
    expect(shown()).toContain(TOTAL);
    expect(shown()).not.toMatch(/\bdue\b/i);
    expect(shown()).not.toMatch(/replaced|newer version/i);
    expect(words(cardOf("Payment"))).toMatch(/canceled.*nothing is owed/i);
    expect(words(cardOf("History"))).toMatch(/Canceled.*Dec 22.*4:30 PM.*Sent by email/);
    expect(offered()).toEqual(["Download PDF"]);
    expect(isOff("Create invoice")).toBe(false);

    server.jobStatus = "canceled";
    await openWith(InvoicePage, canceledInvoice());
    expect(badge()).toBe("Canceled");
    expect(button("Create invoice")).toBeUndefined();

    server.jobStatus = "done";
    await openOver(
      InvoicePage,
      { getJobDetail: jobWithoutCustomer },
      canceledInvoice({ billTo: null, sentTo: null, note: null }),
    );
    expect(badge()).toBe("Canceled");
    expect(button("Create invoice")).toBeUndefined();
  });

  it("Given a canceled invoice, when Create invoice is pressed, then the new draft shows with its own number, and History opens the canceled one and goes back", async () => {
    // Version 2 was canceled: the new invoice's version 1 is still the newer one.
    const first = invoice({ status: "replaced" });
    const canceled = canceledInvoice({ version: 2, previousVersionId: first.id });
    await openWith(InvoicePage, first, canceled);

    await press(button("Create invoice"));

    expect(sentTo("createInvoice")).toHaveLength(1);
    expect(badge()).toBe("Draft");
    expect(words(title())).toContain("1032");
    await press(named(cardOf("History") as HTMLElement, "See invoice 1031"));
    expect(badge()).toBe("Canceled");
    expect(words(title())).toContain("1031");
    // Only the job's current invoice offers a new one.
    expect(button("Create invoice")).toBeUndefined();
    await press(named(cardOf("History") as HTMLElement, "See invoice 1032"));
    expect(badge()).toBe("Draft");
    expect(words(title())).toContain("1032");
  });
});

describe("Create invoice after a canceled one", () => {
  it("Given someone else made the new invoice first, when Create invoice is pressed, then the page shows theirs and says so", async () => {
    const canceled = canceledInvoice();
    await openWith(InvoicePage, canceled);
    store.invoices.push(invoice({ status: "draft", number: 1032 }));

    await press(button("Create invoice"));

    expect(badge()).toBe("Draft");
    expect(words(title())).toContain("1032");
    expect(news()).toMatch(/already had an invoice/i);
  });
});

describe("the jobs list and its drawer", () => {
  const openRow = () =>
    press(
      [...document.querySelectorAll("tbody tr, li")]
        .find((one) => one.textContent?.includes("Sarah Miller"))
        ?.querySelector("button"),
    );
  /** The row as the API lists it: with its invoice while that is sent and unpaid. */
  const listed: (typeof server.answers)["x"] = (input) => {
    const { value } = real("searchJobsTable", input) as { value: { items: object[] } };
    const unpaid = store.invoices.find((one) => one.status === "sent");
    const unpaidInvoice = unpaid && {
      id: unpaid.id,
      number: unpaid.number,
      totalCents: unpaid.totalCents,
      sentAt: unpaid.sentAt,
    };
    return ok({
      ...value,
      items: value.items.map((item) => ({ ...item, unpaidInvoice: unpaidInvoice ?? null })),
    });
  };
  const drawer = () => document.querySelector<HTMLElement>('[role="dialog"]');

  it("Given a job whose invoice is canceled, when its drawer opens, then the card says Canceled, and the job has no unpaid mark; Mark paid from a list that answers invoice_canceled says so", async () => {
    const MARK = "Mark paid for Sarah Miller";
    server.jobStatus = "done";
    store.invoices = [invoice()];
    server.answers.searchJobsTable = listed;
    signedIn({ businesses: { [A]: FULL_OWNER } });
    await open(InvoicePage, invoiceUrl(), JobsPage);
    await go("/jobs");
    expect(button(MARK)).toBeDefined();

    // Another person cancels it while the list still shows it unpaid.
    change(last().id, { status: "replaced", canceledAt: CANCELED_AT });
    await press(button(MARK));
    await pickWay("Cash");
    await press(inCheck("Confirm"));

    expect(sentTo("payInvoice")).toHaveLength(1);
    expect(check()).toBeNull();
    expect(news()).toMatch(/invoice (was|is) canceled/i);
    expect(button(MARK)).toBeUndefined();

    await openRow();

    expect(words(drawer())).toContain("1031");
    expect(words(drawer())).toContain("Canceled");
    expect(words(drawer())).not.toMatch(/replaced|unpaid/i);
  });

  it("Given a canceled invoice, when `payInvoice` is refused with invoice_canceled on the page, then the page says it was canceled", async () => {
    await openWith(InvoicePage, invoice());
    await press(button("Mark as paid"));
    await pickWay("Cash");
    server.answers.payInvoice = () => {
      change(last().id, { status: "replaced", canceledAt: CANCELED_AT });
      return failed(409, "invoice_canceled");
    };

    await press(inCheck("Confirm"));

    expect(check()).toBeNull();
    expect(news()).toMatch(/invoice (was|is) canceled/i);
    expect(badge()).toBe("Canceled");
  });
});
