// Spec: agent-os/specs/2026-12-26-0430-phone-invoices (B563): "Send".
// The real page over the fake API of fake-invoices.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, leave, seen, start } from "../../../test/screen.fake";
import {
  A,
  type Api,
  check,
  EMAIL,
  fakeApi,
  invoice,
  isOff,
  jobOf,
  NOW,
  OWNER,
  offline,
  openInvoice,
  pressTogether,
  readAgain,
  twoVersions,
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
const draft = async () => {
  api.world.invoices = [invoice({ status: "draft" })];
  return openInvoice();
};
const picked = (page: Awaited<ReturnType<typeof openInvoice>>) =>
  page.parts("ChoiceChips")[0]?.picked;
const bodyOf = (at: number) => api.sentTo("sendInvoice")[at]?.body;

describe("the check", () => {
  it("Given a draft, when Send by email is pressed, then what is typed is saved first and the check shows the saved total", async () => {
    const page = await draft();
    await page.type("Tax", "0");

    await page.press("Send by email");

    expect(api.writes()).toEqual(["editInvoice"]);
    expect(check(page)?.title).toBe("Send invoice 1042 for $434.00?");
    expect(page.chips()[0]).toBe("Not paid yet");
  });

  it("Given a draft with no items, or a customer with no email, then Send by email is off", async () => {
    api.world.invoices = [invoice({ status: "draft", lines: [] })];
    const empty = isOff(await openInvoice(), "Send by email");
    await leave();
    api.world.email = null;

    const page = await draft();

    expect(empty).toBe(true);
    expect(isOff(page, "Send by email")).toBe(true);
    expect(page.words()).toContain("This customer has no email. Add one to send the invoice.");
  });

  it("Given a done job, then the check starts with the way the job was paid at its close, and with nothing when that can't be read; given an open job, then with Not paid yet", async () => {
    const starts: unknown[] = [];
    const ask = async () => {
      const page = await draft();
      await page.press("Send by email");
      starts.push(picked(page), isOff(page, "Confirm"));
      await leave();
    };
    await ask();
    api.world.job = jobOf({ status: "done" });
    await ask();
    api.breaks("getJobMoney");
    await ask();

    expect(starts).toEqual(["not_paid", false, "card", false, null, true]);
  });
});

describe("confirm", () => {
  it("Given it is confirmed as Not paid yet, then no payment method is sent and the page shows Unpaid", async () => {
    const page = await draft();
    const { updatedAt } = api.world.invoices[0] ?? {};
    await page.press("Send by email");

    await page.press("Confirm");

    expect(bodyOf(0)).toEqual({ businessId: A, updatedAt });
    expect(check(page)).toBeUndefined();
    expect(page.words()).toEqual(expect.arrayContaining(["Unpaid", `Emailing it to ${EMAIL}`]));
  });

  it("Given it is confirmed with a way, then it is sent and the page shows Paid", async () => {
    const page = await draft();
    await page.press("Send by email");
    await page.pick("Cash");

    await page.press("Confirm");

    expect(bodyOf(0)).toMatchObject({ paymentMethod: "cash" });
    expect(page.words()).toEqual(
      expect.arrayContaining(["Paid", `Emailing it to ${EMAIL}, marked as paid`]),
    );
  });

  it("Given version 2 is sent, then it is the one that shows and version 1 is Replaced", async () => {
    api.world.invoices = twoVersions();
    const page = await openInvoice();
    await page.press("Send by email");
    await page.press("Confirm");

    await page.press("See version 1");

    expect(page.words()).toContain("Replaced");
  });

  it("Given the job was closed after the check opened, when it is confirmed, then nothing is sent: the check asks again with the job's way", async () => {
    const page = await draft();
    await page.press("Send by email");
    api.world.job = jobOf({ status: "done" });

    await page.press("Confirm");
    const again = { sends: api.writes(), way: picked(page), why: check(page)?.failed };
    await page.press("Confirm");

    expect(again).toEqual({
      sends: [],
      way: "card",
      why: "This job changed. Check how the customer paid, then send it.",
    });
    expect(bodyOf(0)).toMatchObject({ paymentMethod: "card" });
  });

  it("Given the job was canceled after the check opened, when it is confirmed, then nothing is sent and the check closes with why", async () => {
    const page = await draft();
    await page.press("Send by email");
    api.world.job = jobOf({ status: "canceled" });

    await page.press("Confirm");

    expect(api.writes()).toEqual([]);
    expect(check(page)).toBeUndefined();
    expect(page.words()).toContain("This job is canceled, so there is nothing to bill");
  });

  it("Given a done job whose way can't be read, when the owner picks one and confirms, then it goes out with that one", async () => {
    api.world.job = jobOf({ status: "done" });
    api.breaks("getJobMoney");
    const page = await draft();
    await page.press("Send by email");
    await page.pick("Venmo");

    await page.press("Confirm");

    expect(bodyOf(0)).toMatchObject({ paymentMethod: "venmo" });
  });

  it.each([
    ["no_customer_email", 422, "This customer has no email. Add one to send the invoice."],
    ["no_business_address", 422, "Every email shows the business address"],
    ["no_lines", 422, "This invoice has no items to bill."],
    ["rate_limited", 429, "Too many tries. Try again later."],
    ["job_not_paid", 409, "Press Mark paid on the job, and its invoice is paid too."],
  ])("Given `%s` (%s), then the check stays open and says which", async (code, status, words) => {
    const page = await draft();
    await page.press("Send by email");
    api.breaks("sendInvoice", () => bad(code, status));

    await page.press("Confirm");

    expect(check(page)?.failed).toContain(words);
  });

  it("Given the draft changed since the check opened, then nothing goes out and the new one shows with a line", async () => {
    const page = await draft();
    await page.press("Send by email");
    api.savedByAnother();

    await page.press("Confirm");

    expect(api.world.invoices[0]?.status).toBe("draft");
    expect(check(page)).toBeUndefined();
    expect(page.words()).toEqual(
      expect.arrayContaining(["Their line", "This invoice changed. Check it, then send it."]),
    );
  });

  it("Given the draft changed since the page read it, when Send by email is pressed, then no check opens over the old total", async () => {
    const page = await draft();
    api.savedByAnother();

    await page.press("Send by email");

    expect(check(page)).toBeUndefined();
    expect(page.words()).toContain("Their line");
  });

  it("Given Confirm is pressed twice at once, then one `sendInvoice` goes", async () => {
    const page = await draft();
    await page.press("Send by email");

    await pressTogether(page, "Confirm");

    expect(api.writes()).toEqual(["sendInvoice"]);
  });

  it("Given a send that got no answer, when a read shows the draft changed since and it is sent again, then a new key goes", async () => {
    const page = await draft();
    await page.press("Send by email");
    const works = api.breaks("sendInvoice", offline);
    await page.press("Confirm");
    works();
    await page.press("Cancel");
    api.savedByAnother();
    await readAgain();
    await page.press("Send by email");

    await page.press("Confirm");

    const [first, second, ...more] = api.keysOf("sendInvoice");
    expect(first).toBeTruthy();
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
    expect(more).toEqual([]);
  });

  it("Given no network at Confirm, then Confirm again sends the same Idempotency-Key", async () => {
    const page = await draft();
    await page.type(NOTE, "My words");
    await page.press("Send by email");
    const works = api.breaks("sendInvoice", offline);
    await page.press("Confirm");
    works();

    await page.press("Confirm");

    const [first, again] = api.keysOf("sendInvoice");
    expect(first).toBeTruthy();
    expect(again).toBe(first);
    expect(page.words()).toContain("Unpaid");
  });
});
