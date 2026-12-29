// Spec: agent-os/specs/2026-12-24-0141-unpaid-in-job-lists (B373), "Web: Mark paid". The Jobs page with
// its hooks in happy-dom; markup assumed in test/mark-paid.fake.ts and test/jobs-page.fake.tsx.
import type { JobsTableRow } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  B,
  button,
  detailsOf,
  dialog,
  doneJob,
  failed,
  host,
  inDialog,
  job,
  later,
  OWNER,
  ok,
  open,
  openButton,
  page,
  press,
  renderAgain,
  rowOf,
  rows,
  settle,
  setUp,
  shown,
  tearDown,
  unpaidGrace,
  view,
  words,
} from "../../../test/jobs-page.fake";
import {
  check,
  inCheck,
  invoiceOf,
  listReads,
  markPaidBy,
  markPaidOf,
  news,
  paidInvoiceOf,
  payKeys,
  pays,
  pickWay,
  pressMarkPaid,
  setOnline,
  WAYS,
} from "../../../test/mark-paid.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const GRACE = "Grace Kim";
const CLOSER = [...OWNER, "job.close"];

/** Grace's row now: unpaid until `payInvoice` works. */
let grace: JobsTableRow;
/** Marks the row paid, as the API does: the job's own amount shows again, on its day. */
const markRowPaid = () => {
  grace = { ...grace, unpaidInvoice: null, needsYou: null };
};
const markedPaid = () => `Invoice ${numberNow} is marked paid`;
let numberNow = 0;

beforeEach(() => {
  setUp();
  setOnline(true);
  auth.businesses = { [A]: CLOSER };
  grace = unpaidGrace();
  numberNow = grace.unpaidInvoice?.number ?? 0;
  const before = grace;
  api.table = (body) => {
    const all = [grace, doneJob()];
    return page(body.unpaid ? all.filter((one) => one.unpaidInvoice) : all);
  };
  api.answers.payInvoice = () => {
    markRowPaid();
    return ok({ invoice: paidInvoiceOf(before) });
  };
});
afterEach(() => {
  setOnline(true);
  tearDown();
});

describe("Mark paid: the check", () => {
  it("Given Mark paid is pressed, then the invoice check opens with the number and the total, no job panel opens and nothing is sent or read", async () => {
    await open(<JobsPage />);
    const before = api.sent.length;

    await pressMarkPaid(GRACE);

    expect(words(check())).toContain(String(numberNow));
    expect(words(check())).toContain("$95.00");
    expect(dialog()).toBeNull();
    expect(api.sent).toHaveLength(before);
  });

  it.each(WAYS)("Given the check, then Confirm is off until %s is picked", async (way) => {
    await open(<JobsPage />);
    await pressMarkPaid(GRACE);
    const before = inCheck("Confirm")?.disabled;

    await pickWay(way);

    expect(before).toBe(true);
    expect(inCheck("Confirm")?.disabled).toBe(false);
    expect(pays()).toEqual([]);
  });

  it("Given a way is picked in the check, then Confirm is off while offline; Cancel sends nothing", async () => {
    await open(<JobsPage />);
    await pressMarkPaid(GRACE);
    await pickWay("Venmo");

    setOnline(false);
    await settle();
    const offline = inCheck("Confirm")?.disabled;
    setOnline(true);
    await settle();
    const online = inCheck("Confirm")?.disabled;
    await press(inCheck("Cancel"));

    expect([offline, online]).toEqual([true, false]);
    expect(check()).toBeNull();
    expect(pays()).toEqual([]);
  });

  it("Given Confirm, then `payInvoice` is sent once with the invoice's id, the method and an Idempotency-Key, also when pressed twice", async () => {
    const id = grace.unpaidInvoice?.id;
    const answer = later();
    api.answers.payInvoice = () => answer.promise;
    await open(<JobsPage />);
    await pressMarkPaid(GRACE);
    await pickWay("Zelle");
    const confirm = inCheck("Confirm");

    await press(confirm);
    await press(confirm);

    expect(pays()).toEqual([
      {
        params: { invoiceId: id },
        body: { businessId: A, paymentMethod: "zelle" },
        idempotencyKey: expect.stringMatching(/./),
      },
    ]);
    answer.answer(ok({ invoice: paidInvoiceOf(grace) }));
    await settle();
    expect(check()).toBeNull();
    expect(pays()).toHaveLength(1);
  });
});

describe("Mark paid: it worked", () => {
  it('Given it worked, then the check closes, "Invoice 1042 is marked paid" shows and is read out, and the list is read again', async () => {
    await open(<JobsPage />);
    const before = listReads();

    await markPaidBy(GRACE);

    expect(check()).toBeNull();
    expect(words(host)).toContain(markedPaid());
    expect(news()).toContain(markedPaid());
    expect(listReads()).toBeGreaterThan(before);
    expect(words(rowOf(GRACE))).not.toContain("Not paid");
    expect(dialog()).toBeNull();
  });

  it("Given the Unpaid view, when its job is marked paid, then the row leaves the list after the read", async () => {
    await open(<JobsPage />);
    await press(view("Not paid"));
    const before = rows().map((row) => words(row).includes(GRACE));

    await markPaidBy(GRACE);

    expect(before).toEqual([true]);
    expect(rows().filter((row) => words(row).includes(GRACE))).toEqual([]);
    expect(shown()).toContain("Everyone has paid");
    expect(news()).toContain(markedPaid());
  });

  it("Given the line that says it is paid, when another view is picked, then the line goes", async () => {
    await open(<JobsPage />);
    await markPaidBy(GRACE);
    const before = news();

    await press(view("Canceled"));

    expect(before).toContain(markedPaid());
    expect(news()).not.toContain(markedPaid());
  });

  it.each([
    ["Clear all", () => press(button("Clear all"))],
    [
      "the drawer's Reset",
      async () => {
        await press(button("Filters"));
        await press(inDialog("Reset"));
      },
    ],
  ])(
    "Given the line that says it is paid, when %s is pressed, then the line goes",
    async (_, clear) => {
      await open(<JobsPage />);
      await press(button("Filters"));
      await press(inDialog("Last 7 days"));
      await press(inDialog("Show 2 jobs"));
      await markPaidBy(GRACE);
      const before = news();

      await clear();

      expect(before).toContain(markedPaid());
      expect(news()).not.toContain(markedPaid());
    },
  );

  it("Given the job's panel is open, when its row is marked paid, then its Invoice card says Paid", async () => {
    const first = grace;
    api.answers.getJobDetail = detailsOf([first]);
    api.answers.getJobInvoice = () =>
      ok({ invoice: grace.unpaidInvoice ? invoiceOf(first) : paidInvoiceOf(first) });
    await open(<JobsPage />);
    await press(openButton(rowOf(GRACE)));
    const invoiceLine = () => document.querySelector('[aria-label="Invoice"]');
    const before = words(invoiceLine());

    await markPaidBy(GRACE);

    expect(before).toContain("Unpaid");
    expect(words(invoiceLine())).toContain("Paid");
    expect(words(invoiceLine())).not.toContain("Unpaid");
  });
});

describe("Mark paid: it did not work", () => {
  it.each([
    ["invoice_paid", "This invoice is already marked paid"],
    ["invoice_replaced", "A newer version was already sent in place of this one"],
    ["permission_denied", "You don't have access to do this"],
    ["not_found", "This invoice can't be marked paid any more"],
  ])(
    "Given a 409 `invoice_paid` or `invoice_replaced`, a 403 or a 404 (%s), then the check closes, a line says why and the list is read again",
    async (code, line) => {
      api.answers.payInvoice = () => failed(code);
      await open(<JobsPage />);
      const before = listReads();

      await markPaidBy(GRACE);

      expect(pays()).toHaveLength(1);
      expect(check()).toBeNull();
      expect(news()).toContain(line);
      expect(news()).not.toContain(markedPaid());
      expect(listReads()).toBeGreaterThan(before);
    },
  );

  it.each(["service_unavailable", "internal_error"])(
    "Given a network failure or 500 (%s), then the check stays open with its line, and Confirm with the same method sends the same key",
    async (code) => {
      const works = api.answers.payInvoice as () => unknown;
      api.answers.payInvoice = () => failed(code);
      await open(<JobsPage />);

      await markPaidBy(GRACE);

      expect(words(check())).toMatch(/didn.t go through/i);
      api.answers.payInvoice = works;
      await press(inCheck("Confirm"));
      const [first, again, ...more] = payKeys();
      expect(first).toBeTruthy();
      expect(again).toBe(first);
      expect(more).toEqual([]);
      expect(check()).toBeNull();
      expect(news()).toContain(markedPaid());
    },
  );

  it("Given a try that failed and Cancel, when Mark paid is pressed again, then it is a new action with its own key", async () => {
    const works = api.answers.payInvoice as () => unknown;
    api.answers.payInvoice = () => failed("service_unavailable");
    await open(<JobsPage />);
    await markPaidBy(GRACE);
    await press(inCheck("Cancel"));
    api.answers.payInvoice = works;

    await markPaidBy(GRACE);

    const [first, again] = payKeys();
    expect(again).toBeTruthy();
    expect(again).not.toBe(first);
    expect(news()).toContain(markedPaid());
  });

  it("Given a repeat that answers an invoice that is not paid any more, then the line says so, not that it is paid", async () => {
    // It landed the first time, its answer got lost, and someone undid it since.
    api.answers.payInvoice = () => failed("service_unavailable");
    await open(<JobsPage />);
    await markPaidBy(GRACE);
    api.answers.payInvoice = () => ok({ invoice: invoiceOf(grace) });

    await press(inCheck("Confirm"));

    expect(check()).toBeNull();
    expect(news()).toContain("This invoice isn't marked paid any more");
    expect(shown()).not.toContain(markedPaid());
  });
});

describe("Mark paid: after the check", () => {
  it("Given the check closes, then the focus is on the pressed button, or on the page title when that button is gone", async () => {
    await open(<JobsPage />);
    await pressMarkPaid(GRACE);
    await press(inCheck("Cancel"));
    const afterCancel = document.activeElement;
    const pressed = markPaidOf(GRACE);

    await markPaidBy(GRACE);

    expect(pressed).toBeDefined();
    expect(afterCancel).toBe(pressed);
    expect(markPaidOf(GRACE)).toBeUndefined();
    expect(document.activeElement?.tagName).toBe("H1");
    expect(words(document.activeElement)).toBe("Jobs");
  });

  it("Given another business is picked while an answer is on its way, then the check closes and nothing about the first business shows", async () => {
    const answer = later();
    api.answers.payInvoice = () => answer.promise;
    const paid = paidInvoiceOf(grace);
    const list = api.table;
    api.table = (body) =>
      body.businessId === B ? page([job({ customerName: "Only In B" })]) : list(body);
    await open(<JobsPage />);
    await markPaidBy(GRACE);
    expect(pays()).toHaveLength(1);

    auth.businesses = { [B]: CLOSER };
    await renderAgain();
    const closed = check() === null;
    answer.answer(ok({ invoice: paid }));
    await settle();

    expect(closed).toBe(true);
    expect(rows().map((row) => words(row).includes("Only In B"))).toEqual([true]);
    expect(shown()).not.toContain(GRACE);
    expect(shown()).not.toContain(String(numberNow));
  });
});
