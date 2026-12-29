// Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933), "Lists" and "Mark paid" on the phone: the real Jobs list,
// its sheet and TanStack Query over a fake API.
import type { JobsTableRow } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  held,
  leave,
  open,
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
vi.mock("../not-paid", async () => (await import("../../../test/screen.fake")).notPaid());
vi.mock("../invoices", async () => (await import("../../../test/screen.fake")).invoices());

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const TODAY = "2026-12-22";
const OWNER = ["job.view_all", "job.close", "team.manage"];
const TECH = ["balance.view_own", "job.close", "job.update_status"];
const DONE = "The job is marked paid";

const notPaid: JobsTableRow = {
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
  amountCents: null,
  paymentMethod: null,
  unpaidInvoice: null,
  notPaid: { amountCents: 9500, taxBasisPoints: 825, taxCents: 784, totalCents: 10284 },
  day: "2026-12-19",
  quotedPriceCents: null,
  needsYou: "unpaid",
  lateSince: null,
  techPhone: null,
};

const noPrice: JobsTableRow = {
  ...notPaid,
  notPaid: { amountCents: null, taxBasisPoints: null, taxCents: null, totalCents: null },
};
const paid: JobsTableRow = { ...notPaid, notPaid: null, needsYou: null, amountCents: 9500 };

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
      unpaidCents: 10284,
      stillToDoCents: 0,
    },
    needsYouJobs: items.length,
    allJobs: 23,
  });

type Sent = { params: object; body: Record<string, unknown>; idempotencyKey: string };
let api: ReturnType<typeof fakeRoutes>;
let rows: JobsTableRow[];

beforeEach(async () => {
  await start("2026-12-22T20:10:00.000Z");
  seen.businesses = { [A]: OWNER };
  rows = [notPaid];
  api = fakeRoutes({
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    searchJobsTable: () => table(rows),
    searchJobs: () => good({ items: rows, nextCursor: null, totals: [] }),
    markJobPaid: () => {
      rows = [paid];
      return good({ close: { result: "done" } });
    },
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

const sent = () => api.asked("markJobPaid") as unknown as Sent[];
const SEND = "Mark paid · $102.84";

describe("a job closed as not paid, on Jobs", () => {
  it("Given a price, then its row says what is owed, and Mark paid sends the price before tax with how they paid", async () => {
    const page = await open(JobsList);
    expect(page.rows()[0]?.line).toContain("$102.84 not paid");

    await page.press("Mark paid");
    expect(page.parts("BottomSheet")).toEqual([
      expect.objectContaining({
        title: "How did Grace pay?",
        body: "Dani's part is counted now.",
      }),
    ]);
    expect(page.words()).toContain("$102.84 with the tax");
    expect(page.button(SEND)).toMatchObject({ disabled: true });
    expect(page.words()).toContain("Add how they paid");

    await page.pick("Cash");
    expect(page.parts("Segmented")[0]).toMatchObject({ value: "tech" });
    await page.press(SEND);

    expect(sent()).toHaveLength(1);
    expect(sent()[0]).toMatchObject({
      params: { jobId: notPaid.id },
      body: {
        businessId: A,
        amountCents: 9500,
        paymentMethod: "cash",
        paidTo: "tech",
        confirmPartsAboveAmount: false,
      },
    });
    expect(page.parts("BottomSheet")).toEqual([]);
    expect(page.words()).toContain(DONE);
    expect(page.canPress("Mark paid")).toBe(false);
  });

  it("Given no price, then the row says so, and it can't be sent before the price is typed", async () => {
    rows = [noPrice];
    const page = await open(JobsList);
    expect(page.rows()[0]?.line).toContain("Not paid, no price yet");
    await page.press("Mark paid");
    await page.pick("Card");
    expect(page.words()).toContain("Add the price");
    const [price] = page.parts("AmountInput") as [{ onChangeText: unknown }];
    (price.onChangeText as (text: string) => void)("$150");
    await settle();
    await page.press("Mark paid · $150.00");
    expect(sent()[0]?.body).toMatchObject({
      amountCents: 15_000,
      paymentMethod: "card",
      paidTo: "business",
    });
  });

  it("Given its invoice was sent too, then the job is what is marked paid", async () => {
    rows = [{ ...notPaid, unpaidInvoice: { id: A, number: 1042, totalCents: 10284 } }];
    const page = await open(JobsList);
    await page.press("Mark paid");
    expect(page.parts("BottomSheet")).toHaveLength(1);
    expect(page.parts("Dialog")).toEqual([]);
  });

  it("Given no answer, then it stays with its line, and a second try has the same key", async () => {
    api.routes.markJobPaid = () => bad("service_unavailable");
    const page = await open(JobsList);
    await page.press("Mark paid");
    await page.pick("Zelle");
    await page.press(SEND);
    expect(page.words()).toContain(
      "We can't tell if this worked. Check your connection and try again.",
    );
    await page.press(SEND);
    const [first, again] = sent().map((one) => one.idempotencyKey);
    expect(again).toBe(first);
  });

  it("Given somebody else marked it paid, then the sheet closes and the list says why", async () => {
    api.routes.markJobPaid = () => bad("illegal_status_change", 409);
    const page = await open(JobsList);
    await page.press("Mark paid");
    await page.pick("Cash");
    await page.press(SEND);
    expect(page.parts("BottomSheet")).toEqual([]);
    expect(page.words()).toContain("This job changed. Nothing was saved from here.");
  });

  it("Given the parts cost more, then it asks once more, and the second press says yes", async () => {
    api.routes.markJobPaid = ({ body }) =>
      body?.confirmPartsAboveAmount
        ? good({ close: { result: "done" } })
        : bad("parts_above_amount_not_confirmed", 409);
    const page = await open(JobsList);
    await page.press("Mark paid");
    await page.pick("Cash");
    await page.press(SEND);
    expect(page.words()).toContain(
      "Parts cost more than the job. Check the price, or mark it paid anyway.",
    );
    await page.press("Mark paid anyway");
    expect(sent().map(({ body }) => body.confirmPartsAboveAmount)).toEqual([false, true]);
    expect(page.words()).toContain(DONE);
  });

  it("Given two presses in one moment, then one goes", async () => {
    const wait = held();
    api.routes.markJobPaid = wait.route;
    const page = await open(JobsList);
    await page.press("Mark paid");
    await page.pick("Cash");
    const press = page.button(SEND)?.onPress as () => void;
    press();
    press();
    await settle();
    expect(sent()).toHaveLength(1);
  });

  it("Given a tech's own list, then their job has it too, in their words, and another's or without the right has not", async () => {
    seen.businesses = { [A]: TECH };
    rows = [{ ...notPaid, techId: seen.userId }];
    const page = await open(JobsList);
    expect(page.rows()[0]?.line).toContain("$102.84 not paid");
    await page.press("Mark paid");
    expect(page.parts("BottomSheet")[0]).toMatchObject({ body: "Your part is counted now." });
    await leave();
    seen.businesses = { [A]: ["balance.view_own", "job.update_status"] };
    expect((await open(JobsList)).canPress("Mark paid")).toBe(false);
  });
});
