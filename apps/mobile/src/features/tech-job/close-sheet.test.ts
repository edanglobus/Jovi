// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B903), "The job page": closing a job in the new look. The real page runs
// on the stand-in screen over a fake API; the close goes straight to it (the saved list has its own tests).
import { jsx } from "react/jsx-runtime";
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
import { A, savedClose, scheduled, TECH, workOf } from "../../../test/today.fake";
import { CloseJobScreen } from "./screens/CloseJobScreen";

const phone = vi.hoisted(() => ({ list: null as unknown, isNewLook: true }));

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../appearance", async () => ({
  ...(await vi.importActual<object>("../appearance/components/LightClock")),
  useIsNewLook: () => phone.isNewLook,
}));
vi.mock("../brand", () => ({ MascotCheer: "MascotCheer" }));
vi.mock("../my-schedule", async () => {
  const { valueOrThrow } = await import("../auth");
  return {
    scheduleKey: ["mySchedule"],
    dropEarlierRow: async () => undefined,
    readSavedJobWork: async (_userId: string, businessId: string, jobId: string) => {
      const input = { params: { jobId }, query: { businessId } };
      return { value: valueOrThrow((await seen.api("getJobWork", input)) as never), saved: false };
    },
  };
});
vi.mock("./hooks/use-business-name", () => ({ useBusinessName: () => "Key Pro" }));
vi.mock("./hooks/use-close-outbox", () => ({
  afterClose: async () => undefined,
  afterRound: () => undefined,
  useCloseOutbox: () => phone.list,
}));
vi.mock("./hooks/use-close-photo", () => ({
  useClosePhoto: () => ({ state: { kind: "none" }, takeForClose: () => null, lost: () => null }),
}));

const row = scheduled("c1", "17:15");
const work = workOf(row, "Lucy Hale");
const split = (body: Record<string, unknown> = {}) => ({
  amountCents: body.amountCents,
  partsCents: 0,
  techPartsCents: 0,
  techPercent: 35,
  techCutCents: 5_600,
  techShareCents: 5_600,
  businessShareCents: 10_400,
  balanceChangeCents: body.paidTo === "tech" ? -10_400 : 5_600,
  paidTo: body.paidTo,
});

async function openClose(routes: Parameters<typeof fakeRoutes>[0] = {}, job: object = {}) {
  const api = fakeRoutes({
    getBusinessTaxRate: () => good({ taxBasisPoints: null }),
    getJobWork: () => good({ ...work, job: { ...work.job, quotedPriceCents: 16_000, ...job } }),
    previewJobClose: ({ body }) => good({ preview: split(body) }),
    closeJob: ({ body }) =>
      good({ close: { jobId: row.id, result: "done", money: { ...split(body), parts: [] } } }),
    ...routes,
  });
  const page = await open(() =>
    jsx(CloseJobScreen, { businessId: A, jobId: row.id, mode: "done" }),
  );
  await vi.advanceTimersByTimeAsync(1_000);
  await settle();
  return { page, api };
}

beforeEach(async () => {
  await start("2026-12-22T15:41:00.000Z");
  seen.businesses = { [A]: TECH };
  phone.list = null;
  phone.isNewLook = true;
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("Close the job", () => {
  it("Given a price told, then it asks only how they paid, with what the tech keeps, and the answer closes it", async () => {
    const { page, api } = await openClose();
    expect(page.parts("BottomSheet")).toEqual([
      expect.objectContaining({ title: "How did Lucy pay $160?", line: "You keep $56.00" }),
    ]);
    expect(page.parts("SheetPage")).toEqual([]);

    await page.press("Card");

    expect(api.asked("closeJob")).toHaveLength(1);
    expect(api.asked("closeJob")[0]?.body).toMatchObject({
      result: "done",
      amountCents: 16_000,
      paymentMethod: "card",
      paidTo: "business",
    });
    expect(page.parts("BluePage")).toEqual([
      expect.objectContaining({
        title: "$56.00",
        line: "is yours. The job is closed.",
        notes: ["The business owes you $56.00."],
      }),
    ]);
    await page.press("Next job");
    expect(seen.router.dismissTo).toHaveBeenCalledWith("/today");
  });

  // Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
  const closedNotPaid = (totalCents: number | null) => () =>
    good({
      close: { jobId: row.id, result: "not_paid", money: null, notPaid: { totalCents } },
    });

  it("Given Not paid yet, then the job closes with the price told, and the page says what is to get", async () => {
    const { page, api } = await openClose({ closeJob: closedNotPaid(16_000) });
    await page.press("Not paid yet");
    expect(api.asked("closeJob")).toHaveLength(1);
    expect(api.asked("closeJob")[0]?.body).toMatchObject({
      result: "not_paid",
      amountCents: 16_000,
    });
    expect(page.parts("BluePage")).toEqual([
      expect.objectContaining({
        title: "$160.00",
        line: "to get from the customer. The job is closed.",
      }),
    ]);
  });

  it("Given no price, then only Not paid yet closes it, and it says the price comes later", async () => {
    const { page, api } = await openClose(
      { closeJob: closedNotPaid(null) },
      { quotedPriceCents: null },
    );
    expect(page.button("Close job")).toMatchObject({ disabled: true });
    await page.press("Not paid yet");
    const picked = page.all().filter(({ props }) => props["aria-checked"] === true);
    expect(picked.map(({ kids }) => kids)).toEqual([["Not paid yet"]]);
    expect(page.words()).toContain("You add the price when it's paid.");
    expect(page.words()).not.toContain("Who has the money?");
    await page.press("Close, not paid");
    expect(api.asked("closeJob")[0]?.body).toMatchObject({ result: "not_paid", parts: [] });
    expect(page.parts("BluePage")[0]).toMatchObject({ line: "The customer didn't pay yet." });
  });

  it("Given another price is typed, then the one told on the phone stays under it", async () => {
    const { page } = await openClose();
    await page.press("The amount was different");
    expect(page.words()).not.toContain("The price told was $160.");
    const [price] = page.parts("AmountInput") as [{ onChangeText: unknown }];
    (price.onChangeText as (text: string) => void)("$180");
    await settle();
    expect(page.words()).toContain("The price told was $160.");
  });

  it("Given the question, then all six answers are one press each, in one order", async () => {
    const { page, api } = await openClose();
    expect(page.words().slice(2, 8)).toEqual([
      "Cash",
      "Card",
      "Zelle",
      "Venmo",
      "Check",
      "Not paid yet",
    ]);
    await page.press("Venmo");
    expect(api.asked("closeJob")[0]?.body).toMatchObject({ paymentMethod: "venmo" });
  });

  it("Given a close on its way, then no second answer can go", async () => {
    const { page, api } = await openClose({ closeJob: held().route });
    await page.press("Cash");
    await page.press("Card");
    await page.press("The amount was different");
    expect(page.parts("BottomSheet")).toHaveLength(1);
    expect(api.asked("closeJob")).toHaveLength(1);
  });

  it("Given another amount, then the full form opens with all of it, and closes", async () => {
    const { page } = await openClose();
    await page.press("The amount was different");
    expect(page.parts("BottomSheet")).toEqual([]);
    expect(page.parts("AmountInput")[0]).toMatchObject({ value: "$160" });
    const all = page.words();
    expect(all).toEqual(
      expect.arrayContaining(["Close the job", "Tax", "Parts", "Photo of the finished work"]),
    );
    expect(page.parts("Input").map(({ label }) => label)).toEqual(
      expect.arrayContaining(["Good to know next time (optional)", "Customer email (optional)"]),
    );
    expect(page.parts("Input").map(({ label }) => label)).not.toContain("Part name");
  });

  it("Given parts, then the full form opens with a part to type", async () => {
    const { page } = await openClose();
    await page.press("Add");
    expect(page.parts("Input").map(({ label }) => label)).toContain("Part name");
  });

  // Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices
  it("Given a part to type, then what one cost and what the customer pays are two fields, and it says the cost is never seen (B1007, B1010)", async () => {
    const { page } = await openClose();
    await page.press("Add");
    const labels = page.parts("Input").map(({ label }) => String(label));
    expect(labels.some((label) => label.startsWith("One cost"))).toBe(true);
    expect(labels.some((label) => label.endsWith("pays for one"))).toBe(true);
    expect(page.words().join(" ")).toContain("never sees the cost");
  });

  it("Given no price was told, or the tax rate can't be read, then the full form opens at once", async () => {
    const none = await openClose({}, { quotedPriceCents: null });
    expect(none.page.parts("SheetPage")).toHaveLength(1);
    await leave();
    const unread = await openClose({ getBusinessTaxRate: () => bad("service_unavailable") });
    expect(unread.page.parts("SheetPage")).toHaveLength(1);
  });

  it("Given the close failed, then it says why and they can answer again", async () => {
    let isDown = true;
    const { page, api } = await openClose({
      closeJob: ({ body }) =>
        isDown
          ? bad("internal_error", 500)
          : good({
              close: { jobId: row.id, result: "done", money: { ...split(body), parts: [] } },
            }),
    });
    await page.press("Cash");
    expect(page.parts("BluePage")).toEqual([]);
    expect(page.parts("FormNote").some(({ tone }) => tone === "error")).toBe(true);
    isDown = false;
    await page.press("Cash");
    expect(api.asked("closeJob")).toHaveLength(2);
    expect(page.parts("BluePage")).toHaveLength(1);
  });

  it("Given a close by Venmo failed, then the full form opens with Venmo picked", async () => {
    const { page } = await openClose({ closeJob: () => bad("internal_error", 500) });
    await page.press("Venmo");
    await page.press("The amount was different");
    const picked = page.all().filter(({ props }) => props["aria-checked"] === true);
    expect(picked.map(({ kids }) => kids)).toEqual([["Venmo"]]);
  });

  it("Given two answers in one moment, then one close goes and its answer stays", async () => {
    const wait = held();
    const { page, api } = await openClose({ closeJob: wait.route });
    const [cash, card] = page.parts("Button").map(({ onPress }) => onPress as () => void);
    cash?.();
    card?.();
    await settle();
    expect(api.asked("closeJob")).toHaveLength(1);
    expect(api.asked("closeJob")[0]?.body).toMatchObject({ paymentMethod: "cash" });
  });

  it("Given a saved customer email, then the question doesn't send what it doesn't show; the full form does", async () => {
    const getJobWork = () =>
      good({
        ...work,
        customer: { ...work.customer, email: "lucy@example.com" },
        job: { ...work.job, quotedPriceCents: 16_000 },
      });
    const { page, api } = await openClose({ getJobWork });
    await page.press("Cash");
    expect(api.asked("closeJob")[0]?.body).not.toHaveProperty("customerEmail");
  });

  it("Given the job is not theirs any more, then it says so, with the way back and nothing to answer", async () => {
    const { page } = await openClose({ closeJob: () => bad("not_found", 404) });
    await page.press("Cash");
    expect(page.canPress("Cash")).toBe(false);
    expect(page.text()).not.toMatch(/Lucy/);
    expect(page.words()).toContain("This job changed or is no longer yours.");
    await page.press("Back to the job");
    expect(seen.router.back).toHaveBeenCalled();
  });

  it("Given a close that already waits on the phone, then the blue page says it waits and nothing can be sent twice", async () => {
    const waiting = savedClose(row);
    const body = {
      businessId: A,
      result: "done",
      amountCents: 16_000,
      paymentMethod: "cash",
      paidTo: "tech",
    };
    phone.list = { items: [{ ...waiting, body }], outbox: null, ready: true, broken: 0 };
    const { page } = await openClose({ previewJobClose: () => bad("service_unavailable") });
    expect(page.parts("BluePage")[0]).toMatchObject({ title: "Closed and saved" });
    expect(page.canPress("Cash")).toBe(false);
  });

  it('Given "The customer canceled" waits on the phone, then the page says it is saved and asks nothing', async () => {
    const body = { businessId: A, result: "customer_canceled", reason: "Found the key" };
    phone.list = {
      items: [{ ...savedClose(row), body }],
      outbox: null,
      ready: true,
      broken: 0,
    };
    const { page } = await openClose();
    expect(page.parts("BottomSheet")).toEqual([]);
    expect(page.canPress("Cash")).toBe(false);
    await page.press("Back to Today");
    expect(seen.router.dismissTo).toHaveBeenCalledWith("/today");
  });

  // Spec: agent-os/specs/2027-01-02-1030-source-after-close (B1050)
  const ASK = "Where did they find you?";
  const rowLine = (page: Awaited<ReturnType<typeof openClose>>["page"]) =>
    page.parts("ListRow").find(({ title }) => title === ASK)?.line;

  it("Given the question, when a source is picked, then it is saved at once, the full form has it too, and the close goes without it", async () => {
    const { page, api } = await openClose({ setJobSource: () => good(undefined) });
    expect(rowLine(page)).toBe("Optional");
    await page.press(`Add: ${ASK}`);
    await page.pick("Google");

    expect(api.asked("setJobSource")).toEqual([
      expect.objectContaining({
        params: { jobId: row.id },
        body: { businessId: A, leadSource: "google" },
      }),
    ]);
    expect(rowLine(page)).toBe("Google");
    expect(page.parts("ChoiceChips")).toEqual([]);
    await page.press("The amount was different");
    expect(rowLine(page)).toBe("Google");
    await page.press("Cash");
    await page.press("Close job, $160.00");
    expect(api.asked("closeJob")[0]?.body).not.toHaveProperty("leadSource");
  });

  it("Given the source can't be saved, then the row says so with what was there, and the job still closes", async () => {
    const { page, api } = await openClose(
      { setJobSource: () => bad("service_unavailable") },
      { leadSource: "yelp" },
    );
    await page.press(`Edit: ${ASK}`);
    await page.pick("Google");
    expect(rowLine(page)).toBe("Yelp");
    expect(page.words()).toContain("Not saved. Try again.");

    await page.press("Cash");
    expect(api.asked("closeJob")).toHaveLength(1);
  });

  it("Given a source on its way, then the job can be closed without waiting for it", async () => {
    const { page, api } = await openClose({ setJobSource: held().route });
    await page.press(`Add: ${ASK}`);
    await page.pick("Google");
    expect(rowLine(page)).toBe("Google");
    await page.press("Cash");
    expect(api.asked("closeJob")).toHaveLength(1);
  });
});

// The two looks stand side by side until B920 (ADR 0028).
describe("the full form before the new look", () => {
  beforeEach(() => {
    phone.isNewLook = false;
  });

  it("Given no price, then only the Not paid yet box closes it, and it says the price comes later", async () => {
    const { page, api } = await openClose(
      {
        closeJob: () =>
          good({
            close: {
              jobId: row.id,
              result: "not_paid",
              money: null,
              notPaid: { totalCents: null },
            },
          }),
      },
      { quotedPriceCents: null },
    );
    expect(page.button("Close job")).toMatchObject({ disabled: true });
    const [box] = page.parts("Checkbox") as [{ onCheckedChange: unknown }];
    expect(box).toMatchObject({ label: "Not paid yet", checked: false });
    (box.onCheckedChange as (on: boolean) => void)(true);
    await settle();
    expect(page.words()).toContain("You add the price when it's paid.");
    expect(page.words()).not.toContain("Who has the money?");
    await page.press("Close, not paid");
    expect(api.asked("closeJob")[0]?.body).toMatchObject({ result: "not_paid", parts: [] });
  });

  it("Given Other, then Venmo is picked in its own row", async () => {
    const { page } = await openClose();
    const pick = async (at: number, value: string) => {
      const row = page.parts("Segmented")[at] as { onValueChange: (value: string) => void };
      row.onValueChange(value);
      await settle();
    };
    await pick(0, "other");
    await pick(1, "venmo");
    expect(page.parts("Segmented").map(({ value }) => value)).toEqual(
      expect.arrayContaining(["other", "venmo"]),
    );
  });
});
