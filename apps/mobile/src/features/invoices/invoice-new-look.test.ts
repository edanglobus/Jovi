// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Estimates and invoices on the phone" (B936): the real invoice
// page in the new look over the fake API of fake-invoices.ts.
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, type Page, seen, start } from "../../../test/screen.fake";
import { MarkPaidCheck } from "./components/MarkPaidCheck";
import {
  A,
  type Api,
  EMAIL,
  fakeApi,
  files,
  invoice,
  NOW,
  OWNER,
  offline,
  openInvoice,
  twoVersions,
} from "./fake-invoices";

vi.mock("../appearance", () => ({ useIsNewLook: () => true }));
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
vi.mock("../job-page", async () => vi.importActual<object>("../job-page/hooks/use-contact-tiles"));
vi.mock("../map-apps", () => ({ openDirections: vi.fn() }));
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
});

const head = (page: Page) => {
  const { title, line, isLineLate } = page.parts("DetailPage")[0] ?? {};
  return { title, line, isLineLate };
};
const goesTo = (page: Page) => page.parts("InfoRow")[0]?.value;
const sheet = (page: Page) => page.parts("BottomSheet")[0];
const facts = (page: Page) => page.parts("FactRow").map(({ label, value }) => [label, value]);

describe("a sent invoice", () => {
  it("Given it isn't paid, then the name, a red line, the amount, what is to pay and what can be done stand there", async () => {
    api.world.invoices = [invoice()];
    const page = await openInvoice();

    expect(head(page)).toEqual({
      title: "Sarah Miller",
      line: "Invoice 1042, not paid yet",
      isLineLate: true,
    });
    expect(page.parts("AmountCard")[0]?.amount).toBe("$469.81");
    expect(facts(page)).toEqual([
      ["Rekey cylinder, 2 × $45.00", "$90.00"],
      ["Smart lock", "$249.00"],
      ["Install labor", "$95.00"],
      ["Tax 8.25%", "$35.81"],
      ["To pay", "$469.81"],
    ]);
    expect(page.rows().slice(1)).toMatchObject([
      { title: "Send it again", line: `To ${EMAIL}, last on Dec 22` },
      { title: "Call Sarah" },
      { title: "Save as a PDF" },
      { title: "Make a new version", line: "For a wrong price or name" },
    ]);
    expect(page.parts("HistoryEvent")).toMatchObject([{ title: "Sent", value: "Dec 22" }]);
    await page.press("Call Sarah");
    expect(seen.openUrl).toHaveBeenCalledWith("tel:+13125550142");
    await page.press("Save as a PDF");
    expect(files.shared).toHaveLength(1);
  });

  it("Given They paid me, then a sheet asks how, one press is the answer, and the page says it is paid", async () => {
    api.world.invoices = [invoice()];
    const page = await openInvoice();
    await page.press("They paid me");

    expect(sheet(page)).toMatchObject({
      title: "How did Sarah pay $469.81?",
      body: "This only marks it as paid. It doesn't charge anyone.",
    });
    await page.press("Zelle");

    expect(api.sentTo("payInvoice")[0]?.body).toMatchObject({ paymentMethod: "zelle" });
    expect(sheet(page)).toBeUndefined();
    expect(head(page)).toMatchObject({
      line: "Invoice 1042, paid Dec 22",
      isLineLate: false,
    });
    expect(facts(page).at(-1)).toEqual(["Paid", "$469.81"]);
    expect(page.parts("HistoryEvent")[0]).toMatchObject({
      title: "Paid, Zelle",
      value: "Dec 22",
    });
    expect(page.canPress("They paid me")).toBe(false);
    expect(page.canPress("It isn't paid after all")).toBe(true);
  });

  it("Given no network at the press, then the sheet stays and says so, and the same press again keeps its key", async () => {
    api.world.invoices = [invoice()];
    const page = await openInvoice();
    await page.press("They paid me");
    const works = api.breaks("payInvoice", offline);
    await page.press("Cash");
    expect(page.red()).toContain("No internet. Try again when you're back online");
    works();
    await page.press("Cash");

    const [first, again] = api.keysOf("payInvoice");
    expect(again).toBe(first);
    expect(sheet(page)).toBeUndefined();
  });
});

describe("a draft", () => {
  it("Given a new version, then it says who it is for and which it is, and Send asks how it stands", async () => {
    api.world.invoices = twoVersions();
    const page = await openInvoice();

    expect(head(page)).toMatchObject({
      title: "Invoice 1042",
      line: "For Sarah Miller, 12 Oak St, version 2",
    });
    expect(goesTo(page)).toBe(EMAIL);
    expect(page.button("Send to Sarah")?.disabled).toBe(false);
    await page.press("Send to Sarah");
    expect(page.parts("Dialog")[0]?.title).toBe("Send invoice 1042 for $469.81?");
  });
});

it("Given Mark paid on a list, then the same sheet asks, and one press pays it", async () => {
  const sent = invoice();
  api.world.invoices = [sent];
  const onClose = vi.fn();
  const { id, number, totalCents } = sent;
  const page = await open(() =>
    createElement(MarkPaidCheck, {
      businessId: A,
      invoice: { id, number, totalCents, customerName: null },
      canSend: true,
      onClose,
    }),
  );

  expect(sheet(page)?.title).toBe("How did they pay $469.81?");
  await page.press("Check");

  expect(api.sentTo("payInvoice")[0]?.body).toMatchObject({ paymentMethod: "check" });
  expect(onClose).toHaveBeenCalledWith({ text: "Invoice 1042 is marked paid", isError: false });
});
