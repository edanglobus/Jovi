// Spec: agent-os/specs/2026-12-24-1100-web-no-business (B566): the invoice's page after a refusal. Guards:
// they hold today. The page on the app's query client, every draw looked at
// (test/after-refusal.fake.tsx), on the fakes of test/invoice-page.fake.tsx.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  askInto500,
  OnAppClient,
  REFUSALS,
  refusal,
  refuse,
  seenSince,
  startAppClient,
} from "../../../test/after-refusal.fake";
import {
  button,
  inCheck,
  invoice,
  openWith,
  pickWay,
  press,
  sentTo,
  server,
  setUp,
  shown,
  TOTAL,
  tearDown,
} from "../../../test/invoice-page.fake";
import { InvoicePage } from ".";

vi.mock("../../api", async () => (await import("../../../test/invoice-page.fake")).fakeApi);
vi.mock(
  "../auth/hooks/use-session",
  async () => (await import("../../../test/estimate-session.fake")).fakeSession,
);

const Page = () => (
  <OnAppClient>
    <InvoicePage />
  </OnAppClient>
);
const HELD = ["Sarah Miller", TOTAL];
const setReads = (answer: () => unknown) => {
  server.answers.getJobInvoice = answer;
  server.answers.getJobDetail = answer;
};

beforeEach(async () => {
  setUp();
  startAppClient();
  await openWith(Page, invoice());
});
afterEach(tearDown);

it.each(REFUSALS)(
  "Given an invoice's page is refused (%s), when the next read gets a 500, then no customer or amount shows (guard)",
  async (code) => {
    const held = HELD.filter((text) => shown().includes(text));

    await refuse(setReads, code);
    await askInto500(setReads);

    expect(held).toEqual(HELD);
    expect(seenSince(HELD)).toEqual([]);
  },
);

it("Given an invoice's action gets `no_business`, then it says no access, and reads again (guard)", async () => {
  server.answers.payInvoice = () => refusal("no_business");
  await press(button("Mark as paid"));
  await pickWay("Cash");
  const before = sentTo("getJobInvoice").length;

  await press(inCheck("Confirm"));

  expect(sentTo("payInvoice")).toHaveLength(1);
  expect(shown()).toContain("You don't have access to do this");
  expect(sentTo("getJobInvoice").length).toBeGreaterThan(before);
});
