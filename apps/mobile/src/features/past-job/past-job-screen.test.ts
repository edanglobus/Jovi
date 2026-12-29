// Spec: agent-os/specs/2026-12-26-0430-phone-invoices (B563), "The card on a job": a done job's page has it.
// Spec: agent-os/specs/2026-12-26-0845-owner-sends-receipt (B717): and its Receipt card, with its hook.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fakeRoutes, good, leave, open, seen, start } from "../../../test/screen.fake";
import { PastJobScreen } from "./screens/PastJobScreen";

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
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../invoices", () => ({ InvoiceCard: "InvoiceCard" }));
vi.mock("../thanks", () => ({ ThanksCard: "ThanksCard" }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const job = {
  id: JOB,
  number: 1042,
  businessId: A,
  status: "done",
  jobType: { name: "Lock change" },
  customer: null,
  timeline: [],
};

beforeEach(async () => {
  await start("2026-12-22T20:10:00.000Z");
  fakeRoutes({
    getJobDetail: () => good({ job }),
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    getJobClosePhoto: () => good({ photo: null }),
    getJobMoney: () => good({ money: null }),
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

it("Given a done job, when Past job opens, then it has one Invoice card, for this job", async () => {
  const page = await open(() => jsx(PastJobScreen, { businessId: A, jobId: JOB }));

  expect(page.parts("InvoiceCard")).toEqual([
    { businessId: A, job: expect.objectContaining({ id: JOB, status: "done" }) },
  ]);
});

it("Given the tech asked to fix this job, when the owner opens it, then what they asked shows; another job's question does not, and a tech never asks", async () => {
  const ask = { jobId: JOB, techName: "Dani", reason: "wrong_price", note: "It was $190" };
  let items = [{ ...ask, jobId: "0193b6a0-7c00-7000-8000-0000000000c2" }, ask];
  const routes = {
    getJobDetail: () => good({ job }),
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    getJobClosePhoto: () => good({ photo: null }),
    getJobMoney: () => good({ money: null }),
    listFixRequests: () => good({ items, nextCursor: null }),
  };
  const openJob = () => open(() => jsx(PastJobScreen, { businessId: A, jobId: JOB }));
  seen.businesses = { [A]: ["balance.view_all"] };
  fakeRoutes(routes);
  const asked = (await openJob()).text();
  await leave();
  items = items.slice(0, 1);
  const others = (await openJob()).text();
  await leave();
  seen.businesses = { [A]: ["balance.view_own"] };
  const calls = fakeRoutes(routes);
  await openJob();

  expect(asked).toContain("Dani has a question");
  expect(asked).toContain("Wrong price: It was $190");
  expect(others).not.toContain("has a question");
  expect(calls.asked("listFixRequests")).toEqual([]);
});

it("Given a done job with a saved email, when the owner presses Send receipt, then one is sent and the card says when it went; without the key there is no card", async () => {
  const SENT_AT = "2026-12-22T20:10:00.000Z";
  let receipt = {
    to: "maria@example.com",
    invoiced: false,
    askedAt: null as string | null,
    sentAt: null as string | null,
  };
  seen.businesses = { [A]: ["job.change_amount_after_close"] };
  const { asked } = fakeRoutes({
    getJobDetail: () => good({ job: { ...job, receipt } }),
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    getJobClosePhoto: () => good({ photo: null }),
    getJobMoney: () => good({ money: null }),
    sendReceipt: () => {
      receipt = { ...receipt, askedAt: SENT_AT, sentAt: SENT_AT };
      return good({ receipt });
    },
  });
  const page = await open(() => jsx(PastJobScreen, { businessId: A, jobId: JOB }));
  const before = page.text();

  await page.press("Send receipt");

  expect(before).toContain("Goes to maria@example.com when you send it.");
  expect(asked("sendReceipt")).toEqual([
    expect.objectContaining({ params: { jobId: JOB }, body: { businessId: A } }),
  ]);
  expect(page.text()).toContain("Sent Dec 22, 2:10 PM to maria@example.com");
  expect(page.canPress("Send again")).toBe(true);
  seen.businesses = { [A]: ["job.close"] };
  const other = await open(() => jsx(PastJobScreen, { businessId: A, jobId: JOB }));
  expect(other.text()).not.toContain("receipt");
});

// Spec: agent-os/specs/2026-12-26-2030-told-and-closed-price (B795), Phone
it("Given a job told $150 and closed at $220, then Money shows both, before tax when there is one; nothing without a told price or with the same one", async () => {
  const money = {
    amountCents: 22_000,
    paymentMethod: "cash",
    paidTo: "tech",
    techPercent: 35,
    businessPercent: 65,
    techName: "Dani",
    businessName: "Bright Home",
    partsByTechCents: 0,
    partsByBusinessCents: 0,
    techCutCents: 7_700,
    businessCutCents: 14_300,
    receiptSentAt: null,
  };
  const textOf = async (quotedPriceCents: number | null, tax = {}) => {
    fakeRoutes({
      getJobDetail: () => good({ job: { ...job, quotedPriceCents } }),
      getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
      getJobClosePhoto: () => good({ photo: null }),
      getJobMoney: () => good({ money: { ...money, ...tax } }),
    });
    const page = await open(() => jsx(PastJobScreen, { businessId: A, jobId: JOB }));
    const text = page.text();
    await leave();
    return text;
  };

  const both = await textOf(15_000);
  const taxed = await textOf(15_000, { taxBasisPoints: 1_000, taxCents: 2_200 });
  const none = await textOf(null);
  const same = await textOf(22_000);

  expect(both).toContain("Told $150, closed at $220");
  expect(both).not.toContain("before tax");
  expect(taxed).toContain("$242.00");
  expect(taxed).toContain("Told $150, closed at $220, before tax");
  expect(none).toContain("$220.00");
  expect(none).not.toContain("Told");
  expect(same).not.toContain("Told");
});

it("Given a done job, when Past job opens, then the card for its tech comes before everything else", async () => {
  const page = await open(() => jsx(PastJobScreen, { businessId: A, jobId: JOB }));

  expect(page.parts("ThanksCard")).toEqual([
    { businessId: A, job: expect.objectContaining({ id: JOB }), timeZone: "America/Chicago" },
  ]);
});
