// Spec: agent-os/specs/2026-12-26-0430-phone-invoices (B563): "Offline, leaving, permissions".
// The real page over the fake API of fake-invoices.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, leave, seen, start } from "../../../test/screen.fake";
import {
  A,
  type Api,
  check,
  fakeApi,
  goBack,
  invoice,
  NOW,
  OWNER,
  offline,
  openInvoice,
  timesLeft,
} from "./fake-invoices";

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
vi.mock("expo-crypto", async () => (await import("./fake-invoices")).crypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  shareDeviceNow: (await import("./fake-invoices")).shareDeviceNow,
}));

let api: Api;
beforeEach(async () => {
  await start(NOW);
  seen.businesses = { [A]: OWNER };
  api = fakeApi();
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const NOTE = "Note to customer";
const NO_NET = "No internet. Try again when you're back online";

describe("an action that did not go through", () => {
  it.each([
    ["Resend email", "resendInvoice"],
    ["Make a new version", "reviseInvoice"],
  ])(
    "Given no network, when %s is pressed, then a line says no change was confirmed, and Try again sends the same key",
    async (label, route) => {
      api.world.invoices = [invoice()];
      const page = await openInvoice();
      const works = api.breaks(route, offline);
      await page.press(label);
      const failed = page.words();
      works();

      await page.press("Try again");

      const [first, again, ...more] = api.keysOf(route);
      expect(failed).toContain(NO_NET);
      expect(first).toBeTruthy();
      expect([again, more]).toEqual([first, []]);
      expect(page.words()).not.toContain(NO_NET);
    },
  );

  it.each(["Save draft", "Send by email"])(
    "Given no network and typed text, when %s is pressed, then the typed text stays",
    async (label) => {
      api.world.invoices = [invoice({ status: "draft" })];
      const page = await openInvoice();
      await page.type(NOTE, "My words");
      seen.api = offline;

      await page.press(label);

      expect(page.words()).toContain(NO_NET);
      expect(check(page)).toBeUndefined();
      expect(page.field(NOTE)?.value).toBe("My words");
    },
  );

  it.each([
    ["Resend email", "resendInvoice", "invoice_replaced", "A newer version was already sent"],
    ["Resend email", "resendInvoice", "sent_as_paid", "It wasn't emailed: its PDF still says paid"],
    ["Make a new version", "reviseInvoice", "invoice_paid", "This invoice is already marked paid"],
    ["Make a new version", "reviseInvoice", "not_newest", "There is already a newer version"],
    ["Download PDF", "getInvoicePdf", "invoice_draft", "This invoice is still a draft"],
  ])(
    "Given %s and a 409 on `%s` that says `%s`, then the page reads again and says in one line why nothing happened",
    async (label, route, code, why) => {
      api.world.invoices = [invoice()];
      const page = await openInvoice();
      const reads = api.sentTo("getJobInvoice").length;
      api.breaks(route, () => bad(code, 409));

      await page.press(label);

      expect(page.text()).toContain(why);
      expect(api.sentTo("getJobInvoice").length).toBeGreaterThan(reads);
      expect(page.canPress("Try again")).toBe(false);
    },
  );
});

it("Given typed text on a draft someone else sent meanwhile, when it is saved, then the sent one shows, read only, with why", async () => {
  api.world.invoices = [invoice({ status: "draft" })];
  const page = await openInvoice();
  await page.type(NOTE, "My words");
  api.world.invoices = api.world.invoices.map((one) => ({ ...one, status: "sent", sentAt: NOW }));

  await page.press("Save draft");

  expect(page.words()).toEqual(expect.arrayContaining(["Unpaid", "This draft was already sent"]));
  expect(page.field(NOTE)).toBeUndefined();
  expect(page.text()).not.toContain("My words");
});

describe("leaving", () => {
  it("Given unsaved text, when the person goes back, then a check asks; Keep editing keeps it", async () => {
    api.world.invoices = [invoice({ status: "draft" })];
    const page = await openInvoice();
    await page.type(NOTE, "My words");

    await goBack();
    const asked = [check(page)?.title, timesLeft()];
    await page.press("Keep editing");
    const kept = page.field(NOTE)?.value;
    await goBack();
    await page.press("Leave without saving");

    expect(asked).toEqual(["Leave without saving?", 0]);
    expect(kept).toBe("My words");
    expect(timesLeft()).toBe(1);
    expect(api.writes()).toEqual([]);
  });

  it("Given nothing unsaved, when the person goes back, then nothing asks", async () => {
    api.world.invoices = [invoice({ status: "draft" })];
    const page = await openInvoice();
    await page.type(NOTE, "My words");
    await page.press("Save draft");

    await goBack();

    expect(check(page)).toBeUndefined();
    expect(timesLeft()).toBe(1);
  });
});
