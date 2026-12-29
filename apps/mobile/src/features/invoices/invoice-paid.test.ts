// Spec: agent-os/specs/2026-12-26-0430-phone-invoices (B563): "Mark as paid and undo".
// The real page over the fake API of fake-invoices.ts.
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, leave, seen, start } from "../../../test/screen.fake";
import {
  A,
  type Api,
  check,
  fakeApi,
  invoice,
  isOff,
  NOW,
  OWNER,
  offline,
  openInvoice,
  pressTogether,
  readAgain,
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

const openWith = async (status: "sent" | "paid") => {
  api.world.invoices = [invoice({ status })];
  return openInvoice();
};

describe("mark as paid", () => {
  it("Given an unpaid invoice, when Mark as paid is pressed, then a check shows the number and total and says it charges nothing; Confirm is off until a way is picked, and nothing is sent before it", async () => {
    const page = await openWith("sent");

    await page.press("Mark as paid");
    const before = isOff(page, "Confirm");
    await page.press("Confirm");
    await page.pick("Zelle");

    expect(check(page)).toMatchObject({
      title: "Mark invoice 1042 for $469.81 as paid?",
      body: "This charges nothing and changes no split or balance.",
    });
    expect(page.chips()).toEqual(["Cash", "Card", "Check", "Zelle", "Venmo"]);
    expect([before, isOff(page, "Confirm")]).toEqual([true, false]);
    expect(api.writes()).toEqual([]);
  });

  it("Given it is confirmed, then `payInvoice` holds the way, and the page shows Paid; the Jobs list reads again", async () => {
    const page = await openWith("sent");
    const jobs = ["jobsSearch", A];
    const client = seen.client as QueryClient;
    client.setQueryData(jobs, []);
    await page.press("Mark as paid");
    await page.pick("Zelle");

    await page.press("Confirm");

    expect(api.sentTo("payInvoice")).toEqual([
      {
        params: { invoiceId: api.world.invoices[0]?.id },
        body: { businessId: A, paymentMethod: "zelle" },
        idempotencyKey: expect.any(String),
      },
    ]);
    expect(check(page)).toBeUndefined();
    expect(page.text()).toContain("Paid Dec 22, 2026 · Zelle");
    expect(page.words()).toContain("Invoice 1042 is marked paid");
    expect(client.getQueryState(jobs)?.isInvalidated).toBe(true);
  });

  it("Given no network at Confirm, then the check stays with a line, and Confirm again sends the same Idempotency-Key", async () => {
    const page = await openWith("sent");
    await page.press("Mark as paid");
    await page.pick("Cash");
    const works = api.breaks("payInvoice", offline);
    await page.press("Confirm");
    const failed = check(page)?.failed;
    works();

    await page.press("Confirm");

    const [first, again, ...more] = api.keysOf("payInvoice");
    expect(failed).toBe("No internet. Try again when you're back online");
    expect(first).toBeTruthy();
    expect([again, more]).toEqual([first, []]);
    expect(page.words()).toContain("Paid");
  });

  it("Given a repeat that answers an invoice not paid any more, then the page says so, not that it is paid", async () => {
    const page = await openWith("sent");
    await page.press("Mark as paid");
    await page.pick("Cash");
    api.breaks("payInvoice", () => ({ ok: true, value: { invoice: api.world.invoices[0] } }));

    await page.press("Confirm");

    expect(page.words()).toContain("This invoice isn't marked paid any more");
    expect(page.words()).toContain("Unpaid");
    expect(page.text()).not.toContain("is marked paid |");
  });

  // Spec: agent-os/specs/2026-12-26-1400-cancel-invoice (B591), "Phone".
  it("Given Mark paid on the phone answers invoice_canceled, when it lands, then a line says the invoice was canceled", async () => {
    const page = await openWith("sent");
    await page.press("Mark as paid");
    await page.pick("Cash");
    api.breaks("payInvoice", () => {
      // The owner canceled it on the web meanwhile.
      const canceledAt = "2026-12-22T19:30:00.000Z";
      api.world.invoices = api.world.invoices.map((one) => ({
        ...one,
        status: "replaced",
        canceledAt,
      }));
      return bad("invoice_canceled", 409);
    });

    await page.press("Confirm");

    expect(api.writes()).toEqual(["payInvoice"]);
    expect(check(page)).toBeUndefined();
    expect(page.text()).toMatch(/invoice (was|is) canceled/i);
    expect(page.words()).not.toContain("Mark as paid");
  });
});

describe("two presses at once", () => {
  it("Given Confirm is pressed twice at once, then one `payInvoice` goes", async () => {
    const page = await openWith("sent");
    await page.press("Mark as paid");
    await page.pick("Cash");

    await pressTogether(page, "Confirm");

    expect(api.writes()).toEqual(["payInvoice"]);
  });

  it("Given Mark as paid is pressed while a resend is on its way, then no check opens", async () => {
    const page = await openWith("sent");
    const never = new Promise(() => undefined);
    api.breaks("resendInvoice", () => never);

    await pressTogether(page, "Resend email", "Mark as paid");

    expect(check(page)).toBeUndefined();
  });
});

it("Given a pay that got no answer, when a read shows the invoice changed since and it is paid again, then a new key goes", async () => {
  const page = await openWith("sent");
  const payInCash = async () => {
    await page.press("Mark as paid");
    await page.pick("Cash");
    await page.press("Confirm");
  };
  const works = api.breaks("payInvoice", offline);
  await payInCash();
  works();
  await page.press("Cancel");
  api.world.invoices = api.world.invoices.map((one) => ({ ...one, updatedAt: NOW }));
  await readAgain();

  await payInCash();

  const [first, second, ...more] = api.keysOf("payInvoice");
  expect(first).toBeTruthy();
  expect(second).toBeTruthy();
  expect(second).not.toBe(first);
  expect(more).toEqual([]);
});

it("Mark as paid is the outlined button, as drawn", async () => {
  const page = await openWith("sent");

  expect(page.parts("Button").find((one) => one.children === "Mark as paid")?.variant).toBe(
    "secondary",
  );
});

describe("undo", () => {
  it("Given a paid invoice, when Undo paid is pressed and confirmed, then `undoInvoicePaid` is sent and the page shows Unpaid", async () => {
    const page = await openWith("paid");
    await page.press("Undo paid");
    const asked = check(page)?.title;
    const before = api.writes();

    await page.press("Confirm");

    expect(asked).toBe("Mark invoice 1042 for $469.81 unpaid again?");
    expect(before).toEqual([]);
    expect(api.writes()).toEqual(["undoInvoicePaid"]);
    expect(page.words()).toEqual(
      expect.arrayContaining(["Unpaid", "Invoice 1042 is unpaid again"]),
    );
  });

  it("Given no network at Confirm, then Confirm again sends the same Idempotency-Key", async () => {
    const page = await openWith("paid");
    await page.press("Undo paid");
    const works = api.breaks("undoInvoicePaid", offline);
    await page.press("Confirm");
    works();

    await page.press("Confirm");

    const [first, again, ...more] = api.keysOf("undoInvoicePaid");
    expect(first).toBeTruthy();
    expect([again, more]).toEqual([first, []]);
    expect(page.words()).toContain("Unpaid");
  });

  it("Given a person without `job.change_amount_after_close`, then there is no Undo paid", async () => {
    seen.businesses = { [A]: OWNER.filter((key) => key !== "job.change_amount_after_close") };

    const page = await openWith("paid");

    expect(page.words()).toContain("Paid");
    expect(page.canPress("Undo paid")).toBe(false);
  });
});
