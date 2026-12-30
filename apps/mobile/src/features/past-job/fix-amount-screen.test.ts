// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 6. The split is always the API's.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  leave,
  never,
  open,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { FixAmountScreen } from "./screens/FixAmountScreen";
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
const look = vi.hoisted(() => ({ isNew: false }));
vi.mock("../appearance", () => ({ useIsNewLook: () => look.isNew }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../invoices", () => ({ InvoiceCard: "InvoiceCard" }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const job = {
  id: JOB,
  number: 1002,
  scheduledAt: null,
  quotedPriceCents: null,
  businessId: A,
  status: "done",
  techId: "0193b6a0-7c00-7000-8000-0000000000d1",
  techName: "Mike Reyes",
  jobType: { name: "Rekey" },
  customer: null,
  timeline: [
    {
      toStatus: "done",
      fromStatus: "arrived",
      at: "2026-12-22T18:00:00.000Z",
      byName: "Mike Reyes",
    },
  ],
};
/** A made-up split, unlike any sum of the app's own. */
const split = (amountCents: number, techShareCents: number, businessKeepsCents: number) => ({
  amountCents,
  techShareCents,
  businessShareCents: businessKeepsCents,
  businessKeepsCents,
});
const NOW = split(18_000, 6_301, 11_702);

const routes = (more: Record<string, (input: never) => unknown> = {}) =>
  fakeRoutes({
    getJobDetail: () => good({ job }),
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    getJobClosePhoto: () => good({ photo: null }),
    getJobMoney: () =>
      good({
        money: {
          amountCents: 18_000,
          paymentMethod: "cash",
          partsByTechCents: 0,
          partsByBusinessCents: 0,
          techName: "Mike Reyes",
          businessName: "Bright Home Services",
          techPercent: 35,
          businessPercent: 65,
          techCutCents: 6_301,
          businessCutCents: 11_702,
          receiptSentAt: null,
        },
      }),
    previewJobCorrection: ({ query }) =>
      good({
        preview: {
          techPercent: 35,
          partsCents: 0,
          paidTo: "tech",
          now: NOW,
          after: query?.amountCents === undefined ? null : split(22_000, 7_703, 14_304),
        },
      }),
    correctJobAmount: () => good({ job, close: {}, correctionCents: 1_402 }),
    ...(more as Record<string, () => unknown>),
  });

const openFix = () => open(() => jsx(FixAmountScreen, { businessId: A, jobId: JOB }));
const openPast = () => open(() => jsx(PastJobScreen, { businessId: A, jobId: JOB }));

/** Types the price and lets the split for it come. */
async function typePrice(page: Awaited<ReturnType<typeof openFix>>, text: string) {
  const [price] = page.parts("AmountInput") as [{ onChangeText: (text: string) => void }];
  price.onChangeText(text);
  await settle();
  await settle(300);
}

beforeEach(async () => {
  await start("2026-12-22T20:10:00.000Z");
  seen.businesses = { [A]: ["job.change_amount_after_close"] };
  look.isNew = false;
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("a closed job's page", () => {
  it("Given a person who may change it, then Fix the amount stands in Money and opens its page", async () => {
    routes();
    const page = await openPast();

    await page.press("Fix the amount");

    expect(seen.router.push).toHaveBeenCalledWith({
      pathname: "/past-job/fix/[jobId]",
      params: { jobId: JOB, businessId: A },
    });
    expect(page.text()).not.toContain("can't be edited");
  });

  it("Given a person who may not, then there is no button and the page says who to tell", async () => {
    seen.businesses = { [A]: ["job.close"] };
    routes();

    const page = await openPast();

    expect(page.text()).not.toContain("Fix the amount");
    expect(page.text()).toContain(
      "Closed jobs can't be edited. Tell the owner if something is wrong.",
    );
  });
});

describe("Fix the amount", () => {
  it("Given it opens, then the price is the one it closed at, and Save waits for a new one", async () => {
    routes();

    const page = await openFix();

    expect(page.parts("AmountInput")[0]).toMatchObject({ label: "New price", value: "$180" });
    expect(page.text()).toContain("Rekey #1002");
    expect(page.text()).toContain("It closed at $180.00");
    expect(page.text()).toContain("Change the price");
    expect(page.button("Save the new amount")?.disabled).toBe(true);
  });

  it("Given a new price, then the API's split shows before and after, and Save waits for the reason", async () => {
    const { asked } = routes();
    const page = await openFix();

    await typePrice(page, "$220");

    expect(asked("previewJobCorrection").at(-1)?.query).toEqual({
      businessId: A,
      amountCents: 22_000,
    });
    expect(page.parts("MoneyLines")[0]?.lines).toEqual([
      expect.objectContaining({ label: "Mike's share (35%)", amount: "$63.01 → $77.03" }),
      expect.objectContaining({ label: "You keep", amount: "$117.02 → $143.04" }),
    ]);
    expect(page.text()).toContain("Add a reason");
    expect(page.text()).toContain("Mike Reyes sees this reason.");
    expect(page.button("Save the new amount")?.disabled).toBe(true);
  });

  it("Given a price and a reason, when Save is pressed, then both are sent and the page closes", async () => {
    const { asked } = routes();
    const page = await openFix();
    await typePrice(page, "$220");
    await page.type("Reason", " Added a second lock ");

    await page.press("Save the new amount");

    expect(asked("correctJobAmount")).toEqual([
      expect.objectContaining({
        params: { jobId: JOB },
        body: { businessId: A, amountCents: 22_000, reason: "Added a second lock" },
      }),
    ]);
    expect(seen.router.back).toHaveBeenCalledTimes(1);
  });

  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B939)
  it("Given the new look, then the price and why are in one card, the old split is there to strike through, and both are sent", async () => {
    look.isNew = true;
    const api = routes();
    const page = await openFix();
    await page.type("New price", "$220.00");
    await settle();
    await settle(300);
    expect(page.parts("MoneyLines")[0]?.lines).toMatchObject([
      { change: { before: "$63.01", after: "$77.03" } },
      { change: { before: "$117.02", after: "$143.04" } },
    ]);
    await page.type("Reason", "One more lock");
    await page.press("Save the new amount");
    expect(api.asked("correctJobAmount")[0]?.body).toMatchObject({
      amountCents: 22_000,
      reason: "One more lock",
    });
  });

  it("Given the parts cost more, then it asks first, and Save anyway sends it confirmed", async () => {
    const { asked } = routes({
      correctJobAmount: ({ body }: { body: { confirmPartsAboveAmount?: boolean } }) =>
        body.confirmPartsAboveAmount
          ? good({ job, close: {}, correctionCents: 0 })
          : bad("parts_above_amount_not_confirmed", 409),
    });
    const page = await openFix();
    await typePrice(page, "$20");
    await page.type("Reason", "Typed wrong");
    await page.press("Save the new amount");
    const isAsking = page.parts("Dialog")[0]?.visible;

    await page.press("Save anyway");

    expect(isAsking).toBe(true);
    expect(asked("correctJobAmount").at(-1)?.body).toMatchObject({ confirmPartsAboveAmount: true });
    expect(seen.router.back).toHaveBeenCalledTimes(1);
  });

  it("Given no answer to the save, then what is typed stays, and the next press sends the same key", async () => {
    let answer: unknown = bad("service_unavailable");
    const { asked } = routes({ correctJobAmount: () => answer });
    const page = await openFix();
    await typePrice(page, "$220");
    await page.type("Reason", "Added a lock");
    await page.press("Save the new amount");
    const words = page.text();
    answer = good({ job, close: {}, correctionCents: 1 });

    await page.press("Save the new amount");

    expect(words).toContain("No connection. Try again: it saves only once.");
    const keys = asked("correctJobAmount").map(
      (input) => (input as { idempotencyKey?: string }).idempotencyKey,
    );
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    expect(seen.router.back).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["illegal_status_change", "This job changed. Go back and look at it again."],
    ["passed_job", "Only the business that sent this job can do this."],
    ["internal_error", "It may not have saved. Try again: it saves only once."],
    ["rate_limited", "The new amount wasn't saved. Try again."],
  ])("Given the API refuses the save with %s, then the page says why", async (code, words) => {
    routes({ correctJobAmount: () => bad(code, 409) });
    const page = await openFix();
    await typePrice(page, "$220");
    await page.type("Reason", "Added a lock");

    await page.press("Save the new amount");

    expect(page.text()).toContain(words);
    expect(seen.router.back).not.toHaveBeenCalled();
  });

  it.each(["service_unavailable", "internal_error", "illegal_status_change"])(
    "Given a save that ends with %s, then the page behind reads its money again",
    async (code) => {
      const { asked } = routes({ correctJobAmount: () => bad(code) });
      await openPast();
      const page = await openFix();
      await typePrice(page, "$220");
      await page.type("Reason", "Added a lock");
      const before = asked("getJobMoney").length;

      await page.press("Save the new amount");

      expect(asked("getJobMoney").length).toBe(before + 1);
    },
  );

  it("Given the save's answer was lost but it landed, then the page sees the new price and closes", async () => {
    let saved = NOW;
    routes({
      correctJobAmount: () => {
        saved = split(22_000, 7_703, 14_304);
        return bad("service_unavailable");
      },
      previewJobCorrection: () =>
        good({
          preview: { techPercent: 35, partsCents: 0, paidTo: "tech", now: saved, after: saved },
        }),
    });
    const page = await openFix();
    await typePrice(page, "$220");
    await page.type("Reason", "Added a lock");

    await page.press("Save the new amount");

    expect(seen.router.back).toHaveBeenCalledTimes(1);
  });

  it("Given a lost save that landed and a newer price typed since, then the page stays open for it", async () => {
    let now = NOW;
    let hasSignal = true;
    routes({
      correctJobAmount: () => {
        now = split(22_000, 7_703, 14_304);
        hasSignal = false;
        return bad("service_unavailable");
      },
      previewJobCorrection: () =>
        hasSignal
          ? good({ preview: { techPercent: 35, partsCents: 0, paidTo: "tech", now, after: now } })
          : bad("service_unavailable"),
    });
    const page = await openFix();
    await typePrice(page, "$220");
    await page.type("Reason", "Added a lock");
    await page.press("Save the new amount");

    hasSignal = true;
    await typePrice(page, "$250");

    expect(page.text()).toContain("$220");
    expect(seen.router.back).not.toHaveBeenCalled();
  });

  it("Given Save anyway got no answer, when Save is pressed, then the same confirmed save goes again", async () => {
    const answers = [bad("parts_above_amount_not_confirmed", 409), bad("service_unavailable")];
    const { asked } = routes({
      correctJobAmount: () => answers.shift() ?? good({ job, close: {}, correctionCents: 1 }),
    });
    const page = await openFix();
    await typePrice(page, "$20");
    await page.type("Reason", "Typed wrong");
    await page.press("Save the new amount");
    await page.press("Save anyway");

    await page.press("Save the new amount");

    const [first, second, third] = asked("correctJobAmount") as {
      idempotencyKey?: string;
      body?: object;
    }[];
    expect(second?.body).toMatchObject({ confirmPartsAboveAmount: true });
    expect(third).toEqual(second);
    expect(third?.idempotencyKey).toBe(first?.idempotencyKey);
  });

  it("Given it saved, then Save sends nothing more while the page slides away", async () => {
    const { asked } = routes();
    const page = await openFix();
    await typePrice(page, "$220");
    await page.type("Reason", "Added a lock");
    await page.press("Save the new amount");

    await page.press("Save the new amount");

    expect(asked("correctJobAmount")).toHaveLength(1);
  });

  it("Given a tech with no share who has the money, then their line and the note show", async () => {
    routes({
      previewJobCorrection: ({ query }: { query: { amountCents?: number } }) =>
        good({
          preview: {
            techPercent: 0,
            partsCents: 0,
            paidTo: "tech",
            now: split(18_000, 0, 18_000),
            after: query.amountCents === undefined ? null : split(22_000, 0, 22_000),
          },
        }),
    });
    const page = await openFix();

    await typePrice(page, "$220");

    expect(page.parts("MoneyLines")[0]?.lines).toHaveLength(2);
    expect(page.text()).toContain("Mike Reyes sees this reason.");
  });

  it("Given the split for the new price is on its way, then no old split stands under it", async () => {
    routes({
      previewJobCorrection: ({ query }: { query: { amountCents?: number } }) =>
        query.amountCents === undefined
          ? good({
              preview: { techPercent: 35, partsCents: 0, paidTo: "tech", now: NOW, after: null },
            })
          : never(),
    });
    const page = await openFix();

    await typePrice(page, "$220");

    expect(page.parts("MoneyLines")).toEqual([]);
    expect(page.text()).toContain("Working out the split…");
  });

  it("Given an owner did the job, then only what the business keeps shows, and nobody is named", async () => {
    const all = (cents: number) => split(cents, 0, cents);
    routes({
      previewJobCorrection: ({ query }: { query: { amountCents?: number } }) =>
        good({
          preview: {
            techPercent: 0,
            partsCents: 0,
            paidTo: "business",
            now: all(18_000),
            after: query.amountCents === undefined ? null : all(22_000),
          },
        }),
    });
    const page = await openFix();

    await typePrice(page, "$220");

    expect(page.parts("MoneyLines")[0]?.lines).toEqual([
      expect.objectContaining({ label: "You keep", amount: "$180.00 → $220.00" }),
    ]);
  });

  it("Given a job with tax, then it says the price is before tax and what the customer pays", async () => {
    const taxed = (one: ReturnType<typeof split>, taxCents: number) => ({
      ...one,
      taxCents,
      taxBasisPoints: 1_000,
    });
    routes({
      previewJobCorrection: ({ query }: { query: { amountCents?: number } }) =>
        good({
          preview: {
            techPercent: 35,
            partsCents: 0,
            paidTo: "tech",
            now: taxed(NOW, 1_800),
            after:
              query.amountCents === undefined ? null : taxed(split(22_000, 7_703, 14_304), 2_200),
          },
        }),
    });
    const page = await openFix();

    await typePrice(page, "$220");

    expect(page.parts("AmountInput")[0]).toMatchObject({ label: "New price, before tax" });
    expect(page.parts("MoneyLines")[0]?.lines).toEqual([
      expect.objectContaining({ label: "Customer pays", amount: "$198.00 → $242.00" }),
      expect.objectContaining({ label: "Mike's share (35%)" }),
      expect.objectContaining({ label: "You keep", amount: "$135.02 → $165.04" }),
    ]);
  });

  it("Given the saved money can't be read, then the page says so and Try again reads it", async () => {
    let answer: unknown = bad("internal_error", 500);
    routes({ previewJobCorrection: () => answer });
    const page = await openFix();
    const failed = page.text();
    answer = good({
      preview: { techPercent: 35, partsCents: 0, paidTo: "tech", now: NOW, after: null },
    });

    await page.press("Try again");

    expect(failed).toContain("This job couldn't load");
    expect(page.parts("AmountInput")[0]).toMatchObject({ value: "$180" });
  });
});
