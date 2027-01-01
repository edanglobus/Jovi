// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Estimates and invoices on the phone" (B936): the real estimate
// page in the new look over the fake API of fake-estimates.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, type Page, seen, settle, start } from "../../../test/screen.fake";
import {
  A,
  type Api,
  EMAIL,
  estimate,
  fakeApi,
  NOW,
  OWNER,
  offline,
  openEstimate,
} from "./fake-estimates";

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
vi.mock("expo-crypto", async () => (await import("./fake-estimates")).crypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../job-page", async () => vi.importActual<object>("../job-page/hooks/use-contact-tiles"));
vi.mock("../map-apps", () => ({ openDirections: vi.fn() }));
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());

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
  const { title, line } = page.parts("DetailPage")[0] ?? {};
  return { title, line };
};
const goesTo = (page: Page) => page.parts("InfoRow")[0]?.value;
const sheet = (page: Page) => page.parts("BottomSheet")[0];
const closeSheet = (page: Page) => (sheet(page) as { onClose: () => void }).onClose();
const facts = (page: Page) => page.parts("FactRow").map(({ label, value }) => [label, value]);

describe("a draft", () => {
  it("Given a new estimate opens, then it says who it is for, no sheet covers it, and Send waits for an item", async () => {
    const page = await openEstimate();

    expect(head(page)).toEqual({ title: "New estimate", line: "For Sarah Miller, 12 Oak St" });
    expect(sheet(page)).toBeUndefined();
    expect(page.button("Send to Sarah")?.disabled).toBe(true);
    expect(page.rows().map(({ title }) => title)).toEqual(["Add an item"]);
  });

  it("Given Add an item, when it is filled in, then the sheet's button says what it comes to, and Save draft sends it", async () => {
    const page = await openEstimate();
    await page.press("Add an item");
    expect(sheet(page)?.title).toBe("Add an item");
    expect(page.button("Done")?.disabled).toBe(true);

    await page.type("What it is", "Schlage B60 deadbolt");
    await page.type("Price for one", "110");
    const one = page.canPress("Add for $110.00");
    const { more, less } = page.field("How many") as Record<string, { onPress?: () => void }>;
    expect([one, less?.onPress]).toEqual([true, undefined]);
    more?.onPress?.();
    await settle();
    await page.press("Add for $220.00");

    expect(sheet(page)).toBeUndefined();
    expect(page.rows()[0]).toMatchObject({
      title: "Schlage B60 deadbolt",
      line: "2 × $110.00",
      end: "$220.00",
    });
    await page.press("Save draft");
    expect(api.sentTo("createEstimate")[0]?.body).toMatchObject({
      lines: [{ text: "Schlage B60 deadbolt", quantity: 2, unitCents: 11_000 }],
    });
  });

  it("Given a sheet closed with nothing typed, then no item is left; given Take it out, the item goes", async () => {
    api.world.estimates = [estimate()];
    const page = await openEstimate();
    await page.press("Add an item");
    closeSheet(page);
    await page.press("Rekey cylinder");

    expect(sheet(page)?.title).toBe("Change the item");
    await page.press("Take it out");

    expect(sheet(page)).toBeUndefined();
    expect(
      page
        .rows()
        .slice(0, 3)
        .map(({ title }) => title),
    ).toEqual(["Smart lock", "Install labor", "Add an item"]);
  });

  it("Given a saved draft, then its totals, the last day it is good, the email, the tax and the note show; Send asks first", async () => {
    api.world.estimates = [estimate()];
    const page = await openEstimate();

    expect(head(page).title).toBe("Estimate E-1007");
    expect(facts(page)).toEqual([
      ["Before tax", "$434.00"],
      ["Tax 8.25%", "$35.81"],
      ["Total", "$469.81"],
    ]);
    expect(page.field("Good for how many days")?.hint).toBe("Good until Jan 21, 2027");
    expect(goesTo(page)).toBe(EMAIL);
    expect(page.field("Tax")?.value).toBe("8.25%");
    expect(page.field("Note to Sarah")?.value).toBe("Old locks taken away.");
    await page.press("Send to Sarah");
    expect(page.parts("Dialog")[0]?.title).toBe("Send E-1007 for $469.81?");
    expect(api.sentTo("sendEstimate")).toEqual([]);
  });

  it("Given a customer with no email, then the page says so and Send is off", async () => {
    api.world.email = null;
    api.world.estimates = [estimate()];
    const page = await openEstimate();

    expect(goesTo(page)).toBe("No email yet");
    expect(page.button("Send to Sarah")?.disabled).toBe(true);
    expect(page.text()).toContain("This customer has no email. Add one to send the estimate.");
  });
});

describe("a sent one", () => {
  it("Given it waits for an answer, then their name, the amount, how far it is, the items and Call stand there", async () => {
    api.world.estimates = [estimate({ status: "sent" })];
    const page = await openEstimate();

    expect(head(page)).toEqual({ title: "Sarah Miller", line: "Estimate E-1007, Lock change" });
    expect(page.parts("AmountCard")[0]?.amount).toBe("$469.81");
    expect(page.text()).toContain("Waiting for Sarah's answer");
    expect(page.text()).toContain("Sent Dec 22, good until Jan 21, 2027");
    expect(page.parts("StepLine")).toEqual([]);
    expect(page.rows().slice(0, 4)).toMatchObject([
      { title: "Rekey cylinder", line: "2 × $45.00", end: "$90.00" },
      { title: "Smart lock" },
      { title: "Install labor" },
      { title: "Tax 8.25%", end: "$35.81" },
    ]);
    await page.press("Call Sarah");
    expect(seen.openUrl).toHaveBeenCalledWith("tel:+13125550142");
  });

  it("Given Sarah said yes, then a sheet with the amount asks how, and one press is the answer", async () => {
    api.world.estimates = [estimate({ status: "sent" })];
    const page = await openEstimate();
    await page.press("Sarah said yes");

    expect(sheet(page)).toMatchObject({
      title: "Sarah said yes to $469.81. How did they tell you?",
      body: "This becomes the job's price and tax, and can't be undone.",
    });
    expect(api.sentTo("decideEstimateByHand")).toEqual([]);
    await page.press("By phone");

    expect(api.sentTo("decideEstimateByHand")[0]?.body).toMatchObject({
      decision: "approved",
      how: "phone",
      totalCents: 46_981,
    });
    expect(sheet(page)).toBeUndefined();
    expect(page.parts("StepLine")[0]).toMatchObject({ passed: 2 });
    expect(page.parts("HistoryEvent")).toMatchObject([
      { title: "Said yes, by phone", value: "Dec 22" },
      { title: "Sent", value: "Dec 22" },
    ]);
    expect(page.canPress("Call Sarah")).toBe(false);
  });

  it("Given no network at the answer, then the sheet stays and says so", async () => {
    api.world.estimates = [estimate({ status: "sent" })];
    const page = await openEstimate();
    await page.press("Sarah said no");
    api.routes.decideEstimateByHand = offline;
    await page.press("In person");

    expect(sheet(page)?.title).toBe("Sarah said no to $469.81. How did they tell you?");
    expect(page.red()).toEqual(["No internet. Try again when you're back online"]);
  });

  it("Given its email failed, then a red line says it and Send it again is a row", async () => {
    api.world.estimates = [estimate({ status: "sent", emailFailedAt: NOW })];
    const page = await openEstimate();

    expect(page.red()).toEqual(["The email didn't go out"]);
    expect(page.row("Send it again")?.line).toBe(`To ${EMAIL}`);
    await page.press("Send it again");
    expect(api.sentTo("resendEstimate")).toHaveLength(1);
  });
});
