// Spec: agent-os/specs/2026-12-26-0615-phone-unpaid (B589, B590), "Jobs: Mark paid" and "Today": the real Jobs
// list, its check and TanStack Query over a fake API. What rows say: jobs-tab.test.ts.
import type { JobsTableRow } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  held,
  leave,
  open,
  type Page,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { JobsList } from "./screens/JobsList";

vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  ...(await vi.importActual<object>("../shell/sheet-handoff")),
}));
vi.mock("../brand", () => ({ Mascot: "Mascot" }));
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());
vi.mock("../tech-job", async () => vi.importActual<object>("../tech-job/routes"));
vi.mock("../invoices", async () => (await import("../../../test/screen.fake")).invoices());

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const INVOICE = "0193b6a0-7c00-7000-8000-0000000000f1";
const TODAY = "2026-12-22";
const OWNER = ["job.view_all", "job.close", "team.manage"];

const unpaid: JobsTableRow = {
  id: "0193b6a0-7c00-7000-8000-000000000101",
  businessId: A,
  number: 1042,
  status: "done",
  urgent: false,
  jobType: { name: "Lock change", icon: "lock" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000d1",
  customerName: "Grace Kim",
  address: "12 Oak St",
  techId: "0193b6a0-7c00-7000-8000-0000000000d2",
  techName: "Dani",
  start: "2026-12-19T16:00:00.000Z",
  closedAt: "2026-12-19T17:00:00.000Z",
  amountCents: 9500,
  paymentMethod: "cash",
  unpaidInvoice: { id: INVOICE, number: 1042, totalCents: 10284 },
  day: "2026-12-19",
  quotedPriceCents: null,
  needsYou: "unpaid",
  lateSince: null,
  techPhone: null,
};

/** As the API gives it once its invoice is paid: still a job, no longer under Needs you. */
const paid: JobsTableRow = { ...unpaid, unpaidInvoice: null, needsYou: null };

const table = (items: JobsTableRow[]) =>
  good({
    items,
    nextCursor: null,
    timeZone: "America/Chicago",
    today: TODAY,
    groups: items.map((item) => ({
      day: item.needsYou ? null : item.day,
      jobs: 1,
      totalCents: 10284,
    })),
    totals: {
      jobs: items.length,
      totalCents: 10284,
      paidCents: 0,
      unpaidCents: items.length ? 10284 : 0,
      stillToDoCents: 0,
    },
    needsYouJobs: items.length,
    allJobs: 23,
  });

const PAID = "Invoice 1042 is marked paid";
type Sent = {
  params: { invoiceId: string };
  body: { paymentMethod: string };
  idempotencyKey: string;
};
let api: ReturnType<typeof fakeRoutes>;
let rows: JobsTableRow[];

beforeEach(async () => {
  await start("2026-12-22T20:10:00.000Z");
  seen.businesses = { [A]: OWNER };
  rows = [unpaid];
  api = fakeRoutes({
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    searchJobsTable: ({ body }) =>
      table(rows.filter((one) => !body?.unpaid || one.unpaidInvoice !== null)),
    searchJobs: () => good({ items: rows, nextCursor: null, totals: [] }),
    payInvoice: () => {
      rows = [paid];
      return good({ invoice: { id: INVOICE, number: 1042, status: "paid" } });
    },
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

const check = (page: Page) => page.parts("Dialog")[0];
const sent = () => api.asked("payInvoice") as unknown as Sent[];
const reads = () => api.asked("searchJobsTable");
const chipsOn = (page: Page) =>
  (page.parts("FilterChips") as [{ chips: { label: string; on: boolean }[] }])[0].chips
    .filter((chip) => chip.on)
    .map((chip) => chip.label);
async function pressChip(page: Page, id: string) {
  const [chips] = page.parts("FilterChips") as [{ onPress: (id: string) => void }];
  chips.onPress(id);
  await settle();
}
async function typeSearch(page: Page, text: string) {
  const [box] = page.parts("Input") as [{ onChangeText: (text: string) => void }];
  box.onChangeText(text);
  await settle();
}
/** The check is open and Cash is picked. */
async function asked() {
  const page = await open(JobsList);
  await page.press("Mark paid");
  await page.pick("Cash");
  return page;
}

describe("the check", () => {
  it("Given Mark paid is pressed, then it shows the number and total, no job opens, and nothing is sent or read; Confirm waits for a way, and Cancel sends nothing", async () => {
    const page = await open(JobsList);
    const before = reads().length;
    const filters = page.chips();

    await page.press("Mark paid");
    const main = check(page)?.main as { disabled: boolean };
    const title = check(page)?.title;
    const ways = page.chips().slice(filters.length);
    await page.press("Cancel");

    expect(title).toBe("Mark invoice 1042 for $102.84 as paid?");
    expect(main.disabled).toBe(true);
    expect(ways).toEqual(["Cash", "Card", "Check", "Zelle", "Venmo"]);
    expect(check(page)).toBeUndefined();
    expect(seen.router.push).not.toHaveBeenCalled();
    expect(sent()).toEqual([]);
    expect(reads()).toHaveLength(before);
  });

  it("Given Confirm is pressed twice at once, then it goes once; then the check is gone, the line says it is paid and the list is read without the row", async () => {
    const page = await open(JobsList);
    await pressChip(page, "unpaid");
    await page.press("Mark paid");
    await page.pick("Cash");
    const confirm = (check(page) as { main: { onPress: () => void } }).main.onPress;
    const before = reads().length;

    confirm();
    confirm();
    await settle();

    expect(sent()).toEqual([
      {
        params: { invoiceId: INVOICE },
        body: { businessId: A, paymentMethod: "cash" },
        idempotencyKey: expect.stringMatching(/.+/),
      },
    ]);
    expect(check(page)).toBeUndefined();
    expect(page.words()).toContain(PAID);
    expect(page.rows()).toEqual([]);
    expect(reads().length).toBe(before + 1);
  });

  it.each([
    ["invoice_paid", 409, "This invoice is already marked paid"],
    ["invoice_replaced", 409, "A newer version was already sent in place of this one"],
    ["permission_denied", 403, "You don't have access to do this"],
    ["not_found", 404, "This invoice can't be marked paid any more"],
  ])(
    "Given %s, then the check closes, a line says why and the list is read again without the old row",
    async (code, status, line) => {
      api.routes.payInvoice = () => {
        rows = [paid];
        return bad(code, status);
      };
      const page = await open(JobsList);
      await pressChip(page, "unpaid");
      const shown = page.rows();
      await page.press("Mark paid");
      await page.pick("Cash");
      const before = reads().length;

      await page.press("Confirm");

      expect(check(page)).toBeUndefined();
      expect(page.words()).toContain(line);
      expect(shown).toHaveLength(1);
      expect(page.rows()).toEqual([]);
      expect(page.words()).not.toContain("Mark paid");
      expect(reads().length).toBe(before + 1);
    },
  );

  it.each([
    [
      "no network",
      () => bad("service_unavailable"),
      "We can't tell if this worked. Check your connection and try again.",
    ],
    ["a 500", () => bad("internal_error", 500), "That didn't go through. Try again."],
  ])(
    "Given %s, then the check stays with its line, and Confirm again sends the same key; opened again, a new one",
    async (_, answer, line) => {
      api.routes.payInvoice = answer;
      const page = await asked();

      await page.press("Confirm");
      const failed = check(page)?.failed;
      await page.press("Confirm");
      await page.press("Cancel");
      await page.press("Mark paid");
      await page.pick("Cash");
      await page.press("Confirm");

      const [first, again, opened] = sent().map((one) => one.idempotencyKey);
      expect(failed).toBe(line);
      expect(again).toBe(first);
      expect(opened).not.toBe(first);
    },
  );

  it("Given a repeat that answers an invoice not paid any more, then the line says so, not that it is paid", async () => {
    api.routes.payInvoice = () => good({ invoice: { id: INVOICE, number: 1042, status: "sent" } });
    const page = await asked();

    await page.press("Confirm");

    expect(page.words()).toContain("This invoice isn't marked paid any more");
    expect(page.words()).not.toContain(PAID);
  });

  it("Given the line shows, when a chip is pressed or a search is typed, then it goes", async () => {
    const page = await asked();
    await page.press("Confirm");
    const said = page.words().includes(PAID);
    await pressChip(page, "in_progress");
    const afterChip = page.words().includes(PAID);
    rows = [unpaid];
    await pressChip(page, "all");
    await page.press("Mark paid");
    await page.pick("Cash");
    await page.press("Confirm");
    const saidAgain = page.words().includes(PAID);

    await typeSearch(page, "ross");

    expect([said, afterChip, saidAgain]).toEqual([true, false, true]);
    expect(page.words()).not.toContain(PAID);
  });

  it("Given the list is refused while the check is open or its answer is on its way, then the check is gone and nothing about the invoice shows", async () => {
    const answer = held();
    api.routes.payInvoice = answer.route;
    const page = await asked();
    void page.press("Confirm");
    await settle();
    api.routes.searchJobsTable = () => bad("permission_denied", 403);

    void (seen.client as { refetchQueries(): Promise<void> }).refetchQueries();
    await settle();
    const gone = check(page);
    answer.answer(good({ invoice: { id: INVOICE, number: 1042, status: "paid" } }));
    await settle();

    expect(gone).toBeUndefined();
    expect(page.text()).not.toContain("1042");
  });

  it.each([
    ["a payment", () => good({ invoice: { id: INVOICE, number: 1042, status: "paid" } })],
    ["a refusal", () => bad("invoice_paid", 409)],
    ["no network", () => bad("service_unavailable")],
  ])(
    "Given the list was refused and came back, and the check is open again, when the old Confirm is answered late with %s, then the open check stays as it is",
    async (_, late) => {
      const answer = held();
      api.routes.payInvoice = answer.route;
      const page = await asked();
      void page.press("Confirm");
      await settle();
      const list = api.routes.searchJobsTable as () => unknown;
      const readAgain = async () => {
        void (seen.client as { refetchQueries(): Promise<void> }).refetchQueries();
        await settle();
      };
      api.routes.searchJobsTable = () => bad("permission_denied", 403);
      await readAgain();
      const gone = check(page);
      api.routes.searchJobsTable = list;
      await readAgain();
      await page.press("Mark paid");
      await page.pick("Card");

      answer.answer(late());
      await settle();

      expect(gone).toBeUndefined();
      expect(check(page)).toMatchObject({
        title: "Mark invoice 1042 for $102.84 as paid?",
        main: { disabled: false },
      });
      expect(check(page)?.failed ?? null).toBeNull();
      expect(page.words()).not.toContain(PAID);
    },
  );
});

describe("Review on Today", () => {
  it("Given Jobs is opened for the unpaid ones, then Unpaid is on with no search or other filter; and again after All was picked", async () => {
    const params: Record<string, string> = {};
    const page = await open(JobsList, params);
    await pressChip(page, "canceled");
    await typeSearch(page, "ross");

    params.view = "unpaid";
    await settle(1000);
    const first = { on: chipsOn(page), ask: reads().at(-1)?.body };
    await pressChip(page, "all");
    const between = chipsOn(page);
    params.view = "unpaid";
    await settle(1000);

    expect(first).toEqual({
      on: ["Not paid"],
      ask: { businessId: A, withUnpaid: true, unpaid: true },
    });
    expect(between).toEqual(["All"]);
    expect(chipsOn(page)).toEqual(["Not paid"]);
  });
});
