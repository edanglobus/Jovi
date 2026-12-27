// Spec: agent-os/specs/2026-12-23-1930-web-invoice-screens (B336 part 1), "Card in the job drawer".
// The jobs page with its hooks in happy-dom. The card is a <section> headed "Invoice".
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { draftOver, FAILED_AT, invoice, TOTAL } from "../../../test/invoice-page.fake";
import {
  A,
  api,
  auth,
  button,
  canceledJob,
  detailsOf,
  dialog,
  doneJob,
  failed,
  job,
  never,
  OWNER,
  ok,
  open,
  openButton,
  openFresh,
  page,
  press,
  rowOf,
  sentTo,
  setUp,
  shown,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const card = () =>
  [...(dialog()?.querySelectorAll("section") ?? [])].find(
    (one) => words(one.querySelector("h2, h3")) === "Invoice",
  );
const linkIn = (name: string) =>
  [...(card()?.querySelectorAll("a") ?? [])].find((one) => words(one) === name);
const viewLink = () => linkIn("View invoice");
const createLink = () => linkIn("Create invoice");
const answers = (one: ReturnType<typeof invoice>) => {
  api.answers.getJobInvoice = () => ok({ invoice: one });
};

async function openDrawer(row = job(), parts: Parameters<typeof detailsOf>[1] = {}) {
  api.table = () => page([row]);
  api.answers.getJobDetail = detailsOf([row], parts);
  await openFresh(<JobsPage />);
  await press(openButton(rowOf(row.customerName as string)));
  return row;
}

beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: [...OWNER, "job.close"] };
  await open(<p />);
});
afterEach(tearDown);

describe("the Invoice card in the job drawer", () => {
  it.each([
    ["draft", "Draft", job],
    ["sent", "Unpaid", job],
    ["paid", "Paid", doneJob],
    ["replaced", "Replaced", canceledJob],
  ] as const)(
    "Given a job with a draft, sent, paid or replaced invoice, when its drawer opens, then the Invoice card shows its number, Draft, Unpaid, Paid or Replaced, the API's total, and View invoice linking to `/jobs/<id>/invoice`; also on a done and a canceled job (%s)",
    async (status, word, on) => {
      answers(invoice({ status }));

      const row = await openDrawer(on());

      expect(words(card())).toContain("1031");
      expect(words(card())).toContain(word);
      expect(words(card())).toContain(TOTAL);
      expect(viewLink()?.getAttribute("href")).toBe(`/jobs/${row.id}/invoice`);
      expect(sentTo("getJobInvoice").at(-1)?.input).toMatchObject({
        params: { jobId: row.id },
        query: { businessId: A },
      });
    },
  );

  // Spec: agent-os/specs/2026-12-23-2230-web-create-invoice (B562), "Card in the job drawer".
  it.each([
    ["open", job],
    ["done", doneJob],
  ])(
    "Given an open or a done job with no invoice, when its drawer opens, then the Invoice card shows Create invoice linking to `/jobs/<id>/invoice` (%s)",
    async (_status, on) => {
      api.answers.getJobInvoice = () => failed("not_found");

      const row = await openDrawer(on());

      expect(createLink()?.getAttribute("href")).toBe(`/jobs/${row.id}/invoice`);
      expect(viewLink()).toBeUndefined();
      expect(sentTo("createInvoice")).toEqual([]);
    },
  );

  it("Given the read of the invoice runs, when the drawer opens, then there is no card", async () => {
    api.answers.getJobInvoice = never;

    await openDrawer();

    expect(dialog()).not.toBeNull();
    expect(sentTo("getJobInvoice").length).toBeGreaterThan(0);
    expect(card()).toBeUndefined();
  });

  it("Given a canceled job with no invoice, when its drawer opens, then there is no Invoice card", async () => {
    api.answers.getJobInvoice = () => failed("not_found");
    // The control: the same answer on an open job has a card.
    await openDrawer();
    expect(card()).toBeDefined();
    const before = sentTo("getJobInvoice").length;

    await openDrawer(canceledJob());

    expect(dialog()).not.toBeNull();
    expect(sentTo("getJobInvoice").length).toBeGreaterThan(before);
    expect(card()).toBeUndefined();
  });

  it("Given an erased customer, when the drawer of a job with no invoice opens, then there is no Invoice card; a person without `customer.view` still has Create invoice", async () => {
    api.answers.getJobInvoice = () => failed("not_found");
    const erased = { customer: null };
    auth.businesses = { [A]: [...OWNER, "job.close", "customer.view"] };
    await openDrawer(job(), erased);
    expect(dialog()).not.toBeNull();
    expect(card()).toBeUndefined();

    auth.businesses = { [A]: [...OWNER, "job.close"].filter((one) => one !== "customer.view") };
    await openDrawer(job(), erased);
    expect(createLink()).toBeDefined();
  });

  it("Given an invoice with `emailFailedAt`, or a draft whose version before it has it, when the drawer opens, then the card says the email failed", async () => {
    const failedOne = invoice({ emailFailedAt: FAILED_AT });
    api.answers.getInvoice = () => ok({ invoice: failedOne });
    for (const one of [failedOne, draftOver(failedOne)]) {
      answers(one);

      await openDrawer();

      expect(words(card())).toMatch(/email (failed|didn.t go out)/i);
    }
    // The control: nothing failed, nothing said.
    answers(invoice());
    await openDrawer();
    expect(words(card())).toContain("1031");
    expect(words(card())).not.toMatch(/email/i);
  });

  // B525. Spec: agent-os/specs/2026-12-25-1901-email-waits-for-tomorrow
  it('Given a waiting invoice, or a draft over it, when the job drawer opens, then its card has the badge "The email is waiting"', async () => {
    const waiting = invoice({ emailWaitsUntil: "2026-12-23T00:01:00.000Z" });
    api.answers.getInvoice = () => ok({ invoice: waiting });
    for (const one of [waiting, draftOver(waiting)]) {
      answers(one);

      await openDrawer();

      expect(words(card())).toContain("The email is waiting");
      expect(words(card())).not.toMatch(/didn.t go out/i);
    }
  });

  it("Given the invoice read fails with anything but a 403 or 404, when the drawer shows, then only the card says it couldn't load, with Try again; the rest of the drawer works", async () => {
    // The Money card reads by itself too: it must not be the one that fails here.
    api.answers.previewJobPercent = never;
    for (const code of ["permission_denied", "no_business"]) {
      api.answers.getJobInvoice = () => failed(code);
      await openDrawer();
      expect(card()).toBeUndefined();
    }
    api.answers.getJobInvoice = () => failed("internal_error");
    await openDrawer();
    expect(words(card())).toMatch(/couldn.t load/i);
    expect(shown().match(/couldn.t load/gi)).toHaveLength(1);
    expect(words(dialog())).toContain("Dani Reyes");
    answers(invoice());

    await press(
      [...(card()?.querySelectorAll("button") ?? [])].find((one) => words(one) === "Try again"),
    );

    expect(words(card())).toContain("1031");
    await press(button("Close"));
    expect(dialog()).toBeNull();
  });
});
