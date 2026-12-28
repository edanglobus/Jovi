// Spec: agent-os/specs/2026-12-26-0500-phone-owner-close (B522): an owner closes a tech's job, on the real
// page. The photo and the saved list have their own tests; here the close goes straight to the API.
import { type Cents, closeJob, type JobStatus, previewJobClose, taxOf } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  held,
  leave,
  open,
  type Page,
  seen,
  settle,
  signInAs,
  start,
} from "../../../test/screen.fake";
import { CloseJobScreen } from "../tech-job";
import { closeJobButton } from "./owner-job";
import { OwnerJobCloseScreen } from "./screens/OwnerJobCloseScreen";
import { OwnerJobScreen } from "./screens/OwnerJobScreen";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-crypto", () => ({ randomUUID: () => "0193b6a0-7c00-7000-8000-0000000000ff" }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => ({
  ...(await vi.importActual<object>("../shell/hooks/use-business-time-zone")),
  useCloseInsets: () => ({}),
  BackPage: "TabPage",
  ReadNote: "ReadNote",
  BottomSheet: "BottomSheet",
  onAccountWipe: () => undefined,
  setWaitingCount: () => undefined,
  setUnsentSource: () => undefined,
}));
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../brand", () => ({ MascotCheer: "MascotCheer" }));
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("../estimates", () => ({ EstimateCard: () => null }));
vi.mock("../invoices", () => ({ InvoiceCard: () => null }));
vi.mock("../tech-job/hooks/phone-location", () => ({ phoneLocation: {} }));
vi.mock("../photos", () => ({ photoErrorCodes: [], prepareLimits: {} }));
vi.mock("../my-schedule", () => ({
  useWorkBusinesses: () => ({ businesses: undefined }),
  dropEarlierRow: async () => undefined,
  readSavedJobWork: async () => {
    const answer = (await seen.api("getJobWork", {})) as { ok: boolean; value: unknown };
    if (!answer.ok) throw new Error("not read");
    return { value: answer.value, saved: false };
  },
}));
/** The phone's saved list; null: the close goes straight to the API. */
const phone = vi.hoisted(() => ({ list: null as unknown }));
vi.mock("../tech-job/hooks/use-close-outbox", async (original) => ({
  ...(await original<object>()),
  useCloseOutbox: () => phone.list,
}));
vi.mock("../tech-job/hooks/use-close-photo", () => ({
  useClosePhoto: () => ({ state: { kind: "none" }, takeForClose: () => null }),
}));

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const OWNER = "0193b6a0-7c00-7000-8000-0000000000a9";
const DANI = "0193b6a0-7c00-7000-8000-0000000000d1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000d2";
const ACTIONS = ["job.view_all", "job.close"] as const;

let tech: { techId: string; techName: string | null };
let api: ReturnType<typeof fakeRoutes>;

const arrived = {
  id: JOB,
  businessId: BUSINESS,
  number: 1047,
  status: "arrived",
  jobType: { name: "Lockout", icon: "lock" },
  address: "12 Oak St",
  scheduledAt: "2026-12-25T15:00:00.000Z",
  createdAt: "2026-12-25T14:00:00.000Z",
  durationMinutes: 60,
  quotedPriceCents: null,
  jobPercent: null,
  customer: null,
  customFieldList: [],
  timeline: [],
  openOffers: [],
};

/** 100 to split, 35% to the tech. */
const split = (paidTo: string) => ({
  amountCents: 10_000,
  partsCents: 0,
  techPercent: 35,
  techShareCents: 3_500,
  businessShareCents: 6_500,
  balanceChangeCents: paidTo === "tech" ? -6_500 : 3_500,
  paidTo,
});
const paidTo = (input: { body?: Record<string, unknown> }) => String(input.body?.paidTo);

beforeEach(async () => {
  await start("2026-12-25T16:00:00.000Z");
  signInAs(OWNER);
  phone.list = null;
  tech = { techId: DANI, techName: "Dani Levi" };
  api = fakeRoutes({
    getBusinessTaxRate: () => good({ taxBasisPoints: null }),
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    getJobDetail: () => good({ job: { ...arrived, ...tech } }),
    previewJobPercent: () => good({ preview: {} }),
    previewJobClose: (input) =>
      good({ preview: { ...split(paidTo(input)), techPartsCents: 0, techCutCents: 3_500 } }),
    closeJob: (input) =>
      good({
        close: {
          jobId: JOB,
          result: "done",
          money: { ...split(paidTo(input)), parts: [], paymentMethod: "cash" },
        },
      }),
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

const openPage = () =>
  open(() => OwnerJobCloseScreen({ businessId: BUSINESS, jobId: JOB, closePage: CloseJobScreen }));
const choices = (page: Page) =>
  page
    .parts("Segmented")
    .map(({ options }) => (options as { label: string }[]).map(({ label }) => label));
async function fill(page: Page, how: string) {
  const amount = page.parts("AmountInput")[0];
  (amount?.onChangeText as ((text: string) => void) | undefined)?.("$100");
  await settle();
  const method = page.parts("Segmented")[0];
  (method?.onValueChange as ((how: string) => void) | undefined)?.(how);
  // The split is asked a moment after the last change.
  await settle();
  await settle(1_000);
}

describe("an owner closes a tech's job on the phone", () => {
  it("Given a tech's job, then the page has its number and speaks of the tech by name, with no email to fill", async () => {
    const page = await openPage();
    await fill(page, "cash");

    expect(page.text()).toContain("#1047");
    expect(choices(page).at(-1)).toEqual(["Dani Levi has it", "The business has it"]);
    expect(page.text()).not.toMatch(/You keep|I have it|I paid/);
    expect(page.field("Customer email (optional)")).toBeUndefined();
  });

  // Spec: agent-os/specs/2026-12-27-1425-note-for-next-time (B866)
  it("Given a customer with a name or none, then the note for next time says who sees it, holds 300 characters, and goes with the close", async () => {
    const LABEL = "Good to know next time (optional)";
    const noName = await openPage();
    expect(noName.field(LABEL)).toMatchObject({
      hint: "Whoever goes there next sees this. The customer doesn't.",
      maxLength: 300,
    });
    await leave();

    api.routes.getJobDetail = () =>
      good({ job: { ...arrived, ...tech, customer: { name: "Lucy Hale" } } });
    const page = await openPage();
    await fill(page, "cash");
    const note = page.field(LABEL);
    expect(note?.hint).toBe("Whoever goes to Lucy Hale next sees this. The customer doesn't.");
    (note?.onChangeText as ((text: string) => void) | undefined)?.("Side gate sticks.");
    await settle();
    await page.press("Close job · $100.00");

    expect(api.asked("closeJob")[0]?.body).toMatchObject({ nextTimeNote: "Side gate sticks." });
  });

  it("Given an amount and a method, then the split is the API's, in the owner's words, for the tech the owner saw", async () => {
    const page = await openPage();
    await fill(page, "cash");
    const cash = page.text();
    await fill(page, "card");

    expect(cash).toContain("Dani Levi keeps | $35.00 | Dani Levi gives you | $65.00");
    expect(cash).toContain("Dani Levi gets 35%: $35.00");
    expect(page.text()).toContain("You give Dani Levi | $35.00 | You keep | $65.00");
    expect(
      api.asked("previewJobClose").map(({ body }) => previewJobClose.body.parse(body)),
    ).toEqual(
      expect.arrayContaining([expect.objectContaining({ amountCents: 10_000, techId: DANI })]),
    );
  });

  it("Given another tech takes the job behind the page, then the close still names the tech the owner saw", async () => {
    const page = await openPage();
    await fill(page, "cash");
    tech = { techId: MIKE, techName: "Mike Tan" };
    await (seen.client as { invalidateQueries: () => Promise<void> }).invalidateQueries();
    await settle();
    await page.press("Close job · $100.00");

    expect(api.asked("closeJob").map(({ body }) => closeJob.body.parse(body))).toMatchObject([
      { result: "done", techId: DANI, amountCents: 10_000, paidTo: "tech" },
    ]);
  });

  it("Given it closed, then the page says who has what, the job reads again, and Done goes back", async () => {
    const page = await openPage();
    await fill(page, "cash");
    const client = seen.client as { setQueryData: (key: unknown[], data: unknown) => void } & {
      getQueryState: (key: unknown[]) => { isInvalidated: boolean };
    };
    // Lists that are not open now: Jobs, the calendar and Today must not show the job as open.
    const lists = [["jobsSearch"], ["calendar"], ["today"]];
    for (const list of lists) client.setQueryData(list, {});
    const before = api.asked("getJobDetail").length;
    await page.press("Close job · $100.00");
    const words = page.text();
    await page.press("Done");

    expect(words).toContain("Job closed");
    expect(words).toContain("Customer paid | $100.00 | Dani Levi keeps | $35.00");
    expect(api.asked("getJobDetail").length).toBeGreaterThan(before);
    expect(lists.map((list) => client.getQueryState(list).isInvalidated)).toEqual([
      true,
      true,
      true,
    ]);
    expect(seen.router.back).toHaveBeenCalled();
    expect(page.has("MascotCheer")).toBe(false);
  });

  it("Given the API says the job changed, then the page says so and leads back", async () => {
    api.routes.closeJob = () => bad("job_tech_changed", 409);
    const page = await openPage();
    await fill(page, "cash");
    await page.press("Close job · $100.00");

    expect(page.text()).toContain("This job changed. Nothing was saved from here.");
    expect(page.canPress("Back to the job")).toBe(true);
    // Someone else's job now: the form and the customer are gone from the page.
    expect(page.has("PaidCard") || page.has("Input")).toBe(false);
    expect(page.parts("SheetPage")[0]?.subtitle).toBeUndefined();
  });

  it("Given no network, then the close waits on the phone with the tech's id, and Done goes back", async () => {
    const saved: { body: unknown }[] = [];
    const outbox = {
      save: async (action: { body: unknown }) => void saved.push(action),
      list: async () => [],
      snapshot: () => [],
      rounds: { run: async () => ({}) },
      device: null,
    };
    phone.list = { outbox, items: [], ready: true, broken: 0 };
    api.routes.closeJob = () => bad("service_unavailable", 503);
    const page = await openPage();
    await fill(page, "cash");
    await page.press("Close job · $100.00");
    const words = page.text();
    await page.press("Done");

    expect(words).toContain("Close saved on this phone");
    expect(words).not.toContain("Today");
    expect(saved).toMatchObject([{ kind: "close", jobId: JOB, body: { techId: DANI } }]);
    expect(seen.router.back).toHaveBeenCalled();
  });

  it("Given the owner's own job, then the page speaks to them as a tech", async () => {
    tech = { techId: OWNER, techName: "Olive" };
    const page = await openPage();
    await fill(page, "cash");

    expect(choices(page).at(-1)).toEqual(["I have it", "The business has it"]);
    expect(page.text()).toContain("You keep");
    expect(page.text()).toContain("#1047");
  });

  it("Given the owner's own job with no split, then nobody asks if he or his business has the money or paid a part", async () => {
    tech = { techId: OWNER, techName: "Olive" };
    const none = { techPercent: 0, techShareCents: 0, balanceChangeCents: 0, techCutCents: 0 };
    api.routes.previewJobClose = () =>
      good({ preview: { ...split("business"), ...none, techPartsCents: 0 } });
    const page = await openPage();
    await fill(page, "cash");
    await page.pressIn("Parts", "Add");

    expect(page.text()).toContain("No split: all of it goes to the business.");
    expect(choices(page)).toEqual([["Cash", "Card", "Zelle", "Other"]]);
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top, "Phone" (B720)
describe("tax on the close form", () => {
  /** The API's sums: 35% of the price, the tax on top. */
  const withTax = (input: { body?: Record<string, unknown> }) => {
    const rate = input.body?.taxBasisPoints as number | undefined;
    return {
      ...split(paidTo(input)),
      ...(rate && { taxBasisPoints: rate, taxCents: taxOf(10_000 as Cents, rate) }),
    };
  };
  let jobRate: number | null;
  const tax = (page: Page) => page.field("Tax");
  /** The Tax row, opened: the field is behind Add or Edit (spec 2026-12-27-0140, 2). */
  const openTax = async (page: Page) => {
    const word = page.rows().find(({ title }) => title === "Tax")?.end;
    if (word === "Add" || word === "Edit") await page.pressIn("Tax", word);
    return page;
  };
  /** The main button, whatever sum it says; a disabled one does nothing. */
  const pressClose = async (page: Page) => {
    const label = page.words().find((word) => word.startsWith("Close job"));
    if (label) await page.press(label);
  };
  const sentRates = (id: string) => api.asked(id).map(({ body }) => body?.taxBasisPoints);

  beforeEach(() => {
    jobRate = null;
    api.routes.getJobDetail = () => good({ job: { ...arrived, ...tech, taxBasisPoints: jobRate } });
    api.routes.getBusinessTaxRate = () => good({ taxBasisPoints: 700 });
    api.routes.previewJobClose = (input) =>
      good({ preview: { ...withTax(input), techPartsCents: 0, techCutCents: 3_500 } });
    api.routes.closeJob = (input) =>
      good({
        close: {
          jobId: JOB,
          result: "done",
          money: { ...withTax(input), parts: [], paymentMethod: "cash" },
        },
      });
  });

  it("Given the job has a rate, then Tax starts with it and the saved one is not asked; else it starts with the saved one", async () => {
    jobRate = 825;
    const page = await openTax(await openPage());
    const own = tax(page)?.value;
    const asked = api.asked("getBusinessTaxRate").length;
    await leave();
    jobRate = null;
    await start("2026-12-25T16:00:00.000Z");

    const other = await openTax(await openPage());

    expect([own, asked]).toEqual(["8.25%", 0]);
    expect(tax(other)?.value).toBe("7%");
  });

  it("Given the owner said no tax on this job, then Tax is 0%, the saved rate is not asked and none is sent", async () => {
    jobRate = 0;
    const page = await openTax(await openPage());
    const start = tax(page)?.value;
    await fill(page, "cash");
    await page.press("Close job · $100.00");

    expect(start).toBe("0%");
    expect(api.asked("getBusinessTaxRate")).toEqual([]);
    expect(sentRates("closeJob")).toEqual([undefined]);
  });

  it.each([
    ["8.25%", 825, "8.25%"],
    ["no tax", 0, "0%"],
    ["none", null, "7%"],
  ])(
    "Given the owner's own job with the rate %s, then Tax starts with it, the saved one only for none",
    async (_, rate, shown) => {
      tech = { techId: OWNER, techName: "Olive" };
      jobRate = rate;

      const page = await openTax(await openPage());
      expect(tax(page)?.value).toBe(shown);
    },
  );

  describe("a tech closes their own job from the job page", () => {
    const work = (rate: number | null) => {
      const { client } = seen as unknown as {
        client: { setQueryData: (key: unknown[], data: unknown) => void };
      };
      const job = { ...arrived, techId: DANI, taxBasisPoints: rate };
      client.setQueryData(["jobWork", BUSINESS, JOB, DANI], {
        value: { job, customer: { name: "Sarah", phone: null, email: null } },
      });
    };
    const openClose = () =>
      open(() => CloseJobScreen({ businessId: BUSINESS, jobId: JOB, mode: "done" }));

    beforeEach(() => signInAs(DANI));

    it.each([
      ["8.25%", 825, "8.25%", 825],
      ["no tax", 0, "0%", undefined],
      ["none", null, "7%", 700],
    ])(
      "Given the job's rate is %s, then Tax starts right and the close sends that",
      async (_, rate, shown, sent) => {
        work(rate);
        const page = await openTax(await openClose());
        const start = tax(page)?.value;
        await fill(page, "cash");
        await pressClose(page);

        expect(start).toBe(shown);
        expect(sentRates("closeJob")).toEqual([sent]);
      },
    );

    const answered = (rate: number | null) =>
      good({
        job: { ...arrived, techId: DANI, taxBasisPoints: rate },
        customer: { name: null, phone: null, email: null },
      });

    it.each([
      ["8.25%", 825, "8.25%", 825],
      ["none", null, "7%", 700],
    ])(
      "Given Close was pressed on Today, with no job page under it, and the job's rate is %s, then the job is read here and that is sent",
      async (_, rate, shown, sent) => {
        const read = held();
        api.routes.getJobWork = read.route;
        const page = await openTax(await openClose());
        await fill(page, "cash");
        await pressClose(page);
        const early = sentRates("closeJob");
        read.answer(answered(rate));
        await settle(1_000);
        await openTax(page);
        const start = tax(page)?.value;
        await pressClose(page);

        expect(early).toEqual([]);
        expect(start).toBe(shown);
        expect(sentRates("closeJob")).toEqual([sent]);
      },
    );

    it("Given the job can't be read, then the saved rate does not take its place and the field says so", async () => {
      api.routes.getJobWork = () => bad("service_unavailable", 503);
      const page = await openTax(await openClose());

      expect(tax(page)?.value).toBe("");
      expect(tax(page)?.hint).toContain("Couldn't read the saved tax rate");
      expect(api.asked("getBusinessTaxRate")).toEqual([]);
    });
  });

  it("Given an amount and a rate, then the form says the tax and what the customer pays, the button has the total, and the close says price, tax and total", async () => {
    jobRate = 825;
    const page = await openTax(await openPage());
    await fill(page, "cash");
    const form = page.text();
    await page.press("Close job · $108.25");

    expect(form).toContain("Tax 8.25% | $8.25 | Customer pays | $108.25");
    expect(form).toContain("Dani Levi keeps | $35.00 | Dani Levi gives you | $73.25");
    expect(sentRates("closeJob")).toEqual([825]);
    expect(page.text()).toContain("Price | $100.00 | Tax 8.25% | $8.25 | Customer paid | $108.25");
  });

  it("Given another rate is typed, then the split is asked again with it and the close sends it; emptied, then there is no tax", async () => {
    jobRate = 825;
    const page = await openTax(await openPage());
    await fill(page, "cash");
    await page.type("Tax", "5");
    await settle(1_000);
    const typed = page.text();
    await page.type("Tax", "");
    await settle(1_000);
    const emptied = page.text();
    await page.press("Close job · $100.00");

    expect(typed).toContain("Tax 5% | $5.00 | Customer pays | $105.00");
    expect(sentRates("previewJobClose")).toEqual([825, 500, undefined]);
    expect(emptied).not.toContain("Customer pays");
    expect(sentRates("closeJob")).toEqual([undefined]);
  });

  it.each(["101", "abc"])(
    'Given "%s" in Tax, then the field says what to type, no split is asked and nothing closes',
    async (typed) => {
      const page = await openTax(await openPage());
      await page.type("Tax", typed);
      await fill(page, "cash");
      await pressClose(page);

      expect(tax(page)?.error).toBe("Use 0 to 100, like 8.25");
      expect(api.asked("previewJobClose")).toEqual([]);
      expect(api.asked("closeJob")).toEqual([]);
    },
  );

  it("Given the saved rate is still on its way, then the job can't close without its tax yet; once it came, it can", async () => {
    const rate = held();
    api.routes.getBusinessTaxRate = rate.route;
    const page = await openTax(await openPage());
    await fill(page, "cash");
    await pressClose(page);
    const early = sentRates("closeJob");
    rate.answer(good({ taxBasisPoints: 700 }));
    await settle(1_000);
    await pressClose(page);

    expect(early).toEqual([]);
    expect(sentRates("closeJob")).toEqual([700]);
  });

  it("Given the saved rate can't be read, then the field says so and the job can still close, with what is typed", async () => {
    api.routes.getBusinessTaxRate = () => bad("service_unavailable", 503);
    const page = await openTax(await openPage());
    const hint = tax(page)?.hint;
    await fill(page, "cash");
    await page.type("Tax", "6");
    await settle(1_000);
    await page.press("Close job · $106.00");

    expect(hint).toBe("Couldn't read the saved tax rate. Type it if there is a tax.");
    expect(sentRates("closeJob")).toEqual([600]);
  });
});

describe("Close job on the owner job page", () => {
  it("Given a tech's job, when the owner presses Close job, then the close page opens for it", async () => {
    seen.businesses = { [BUSINESS]: [...ACTIONS] };
    const page = await open(() => OwnerJobScreen({ businessId: BUSINESS, jobId: JOB }));
    await page.press("Close job");

    expect(seen.router.push).toHaveBeenCalledWith({
      pathname: "/owner-job/close/[jobId]",
      params: { jobId: JOB, businessId: BUSINESS },
    });
  });

  const job = (status: JobStatus, techId: string | null = DANI) => ({
    id: JOB,
    businessId: BUSINESS,
    status,
    techId,
  });
  const owner = { [BUSINESS]: [...ACTIONS] };

  it("Given a job a tech holds, then Close job shows from Accepted on, as the main button once Arrived", () => {
    const main = (["accepted", "on_the_way", "arrived"] as const).map(
      (status) => closeJobButton(job(status), owner)?.isMain,
    );

    expect(main).toEqual([false, false, true]);
    expect(closeJobButton(job("arrived"), owner)?.route).toEqual({
      pathname: "/owner-job/close/[jobId]",
      params: { jobId: JOB, businessId: BUSINESS },
    });
  });

  it("Given a new, offered, done or canceled job, no tech, or no `job.close`, then it does not", () => {
    const shown = [
      ...(["new", "offered", "done", "canceled"] as const).map((one) =>
        closeJobButton(job(one), owner),
      ),
      closeJobButton(job("arrived", null), owner),
      closeJobButton(job("arrived"), { [BUSINESS]: ["job.view_all"] }),
      closeJobButton(job("accepted"), { [BUSINESS]: ["job.close"] }),
    ];

    expect(shown).toEqual(shown.map(() => null));
  });
});

// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 2
describe("the price told on the phone", () => {
  const told = (quotedPriceCents: number | null, taxBasisPoints: number | null = null) => {
    api.routes.getJobDetail = () =>
      good({ job: { ...arrived, ...tech, quotedPriceCents, taxBasisPoints } });
    api.routes.getJobWork = () =>
      good({
        job: { ...arrived, techId: DANI, quotedPriceCents, taxBasisPoints },
        customer: { name: "Sarah", phone: null, email: null },
      });
  };
  const price = (page: Page) => page.parts("AmountInput")[0];
  const typePrice = async (page: Page, text: string) => {
    (price(page)?.onChangeText as ((text: string) => void) | undefined)?.(text);
    await settle(1_000);
  };
  const payCash = async (page: Page) => {
    const [method] = page.parts("Segmented");
    (method?.onValueChange as ((how: string) => void) | undefined)?.("cash");
    // The split is asked a moment after the last change.
    await settle();
    await settle(1_000);
  };
  const openAsTech = (mode: "done" | "canceled" = "done") => {
    signInAs(DANI);
    return open(() => CloseJobScreen({ businessId: BUSINESS, jobId: JOB, mode }));
  };
  const sent = () => api.asked("closeJob").map(({ body }) => body);

  it("Given a job with a told price, when a tech opens Close the job, then the price is filled in and says it was told on the phone", async () => {
    told(9_500);
    const page = await openAsTech();
    const whole = price(page);
    await leave();
    await start("2026-12-25T16:00:00.000Z");
    told(9_550);
    const cents = price(await openAsTech());

    expect(whole).toMatchObject({ label: "Price told on the phone", value: "$95" });
    expect(cents?.value).toBe("$95.50");
  });

  it('Given the told price, when they type another one, then the label is "Price" and the close sends what they typed', async () => {
    told(9_500);
    const page = await openAsTech();
    await typePrice(page, "$120");
    const label = price(page)?.label;
    await payCash(page);
    await page.press("Close job · $120.00");

    expect(label).toBe("Price");
    expect(sent()).toMatchObject([{ amountCents: 12_000 }]);
  });

  it("Given the told price, when they clear it, then it stays empty and Close job is off", async () => {
    told(9_500);
    const page = await openAsTech();
    await typePrice(page, "");
    await payCash(page);
    await page.press("Close job");

    expect(price(page)?.value).toBe("");
    expect(sent()).toEqual([]);
  });

  it("Given a job with no told price, then the price starts empty", async () => {
    told(null);
    const page = await openAsTech();

    expect(price(page)).toMatchObject({ label: "Price", value: "" });
  });

  it("Given an owner closes a tech's job, then the price starts with the told one", async () => {
    told(9_500);
    const page = await openPage();

    expect(price(page)).toMatchObject({ label: "Price told on the phone", value: "$95" });
  });

  it("Given the told price and Cash, then the split shows and the close sends that price", async () => {
    told(10_000);
    const page = await openAsTech();
    await payCash(page);
    const words = page.text();
    await page.press("Close job · $100.00");

    expect(words).toContain("You keep | $35.00");
    expect(sent()).toMatchObject([{ amountCents: 10_000, paymentMethod: "cash" }]);
  });

  it("Given a customer who canceled, then no price shows and none is sent", async () => {
    told(9_500);
    const page = await openAsTech("canceled");
    await page.type("Why did the customer cancel?", "Found the key");
    await page.press("Close as canceled");

    expect(page.has("AmountInput")).toBe(false);
    expect(sent()).toMatchObject([{ result: "customer_canceled" }]);
    expect(sent()[0]).not.toHaveProperty("amountCents");
  });

  it("Given the page, then the split comes right after how they paid, then Tax, Parts and Photo", async () => {
    told(10_000);
    const page = await openAsTech();
    await payCash(page);
    const words = page.text();
    const places = ["You keep", "Tax", "Parts", "Photo of the finished work"].map((word) =>
      words.indexOf(word),
    );

    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });

  it('Given no tax, then the Tax row says "No tax" with Add, and Add opens the field', async () => {
    told(9_500);
    const page = await openAsTech();
    const before = [page.text().includes("No tax"), page.field("Tax")];
    await page.pressIn("Tax", "Add");

    expect(before).toEqual([true, undefined]);
    expect(page.field("Tax")).toMatchObject({ value: "", hint: "Added on top of the price" });
  });

  // 14: the off button says what is missing
  it('Given nobody picked how they paid, then "Add how they paid" stands over Close job, and goes once picked', async () => {
    told(9_500);
    const page = await openAsTech();
    const before = page.words().includes("Add how they paid");
    await fill(page, "cash");

    expect([before, page.words().includes("Add how they paid")]).toEqual([true, false]);
  });

  it("Given a rate, then the Tax row says it with Edit; given a wrong or unread one, then the field is open", async () => {
    told(9_500, 825);
    const page = await openAsTech();
    const closed = page.field("Tax");
    const says = page.text().includes("8.25%");
    await page.pressIn("Tax", "Edit");
    await page.type("Tax", "101");
    const wrong = page.field("Tax")?.error;
    const canHide = page.words().includes("Done");
    await leave();
    await start("2026-12-25T16:00:00.000Z");
    told(9_500);
    api.routes.getBusinessTaxRate = () => bad("service_unavailable", 503);
    const other = await openAsTech();
    const unread = other.field("Tax")?.hint;
    await other.type("Tax", "6");
    const line = other.row("Tax")?.line;

    expect([closed, says]).toEqual([undefined, true]);
    expect([wrong, canHide]).toEqual(["Use 0 to 100, like 8.25", false]);
    expect(unread).toContain("Couldn't read the saved tax rate");
    expect([other.field("Tax")?.value, line]).toEqual(["6", "6%"]);
  });

  it("Given the told price is read late, then it fills in, and one typed before stays", async () => {
    told(9_500);
    const answer = api.routes.getJobWork as () => unknown;
    const first = held();
    api.routes.getJobWork = first.route;
    const page = await openAsTech();
    const early = [price(page)?.value, page.row("Tax")?.line];
    first.answer(answer());
    await settle();
    const late = price(page)?.value;
    await leave();
    await start("2026-12-25T16:00:00.000Z");
    const second = held();
    api.routes.getJobWork = second.route;
    const typed = await openAsTech();
    await typePrice(typed, "$120");
    second.answer(answer());
    await settle();

    expect([early, late]).toEqual([["", undefined], "$95"]);
    expect(price(typed)?.value).toBe("$120");
  });

  it("Given the office changes the price while an owner closes, then the new one shows and is sent", async () => {
    told(9_500);
    const page = await openPage();
    told(12_000);
    await (seen.client as { invalidateQueries: () => Promise<void> }).invalidateQueries();
    await settle();
    await payCash(page);
    await page.press("Close job · $120.00");

    expect(sent()).toMatchObject([{ amountCents: 12_000, techId: DANI }]);
  });

  it("Given the parts question is open, when the told price changes, then the question goes and nothing is sent", async () => {
    told(9_500);
    api.routes.closeJob = () => bad("parts_above_amount_not_confirmed", 409);
    const page = await openPage();
    await payCash(page);
    await page.press("Close job · $95.00");
    const asks = page.parts("Dialog")[0]?.visible;
    told(5_000);
    await (seen.client as { invalidateQueries: () => Promise<void> }).invalidateQueries();
    await settle();

    expect([asks, Boolean(page.parts("Dialog")[0]?.visible)]).toEqual([true, false]);
    expect(sent()).toHaveLength(1);
  });
});

// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes (4)
describe("a person closes their own job with no signal", () => {
  /** The list on the phone, and an API that can't be reached from now on. */
  const loseSignal = () => {
    api.routes.closeJob = () => bad("service_unavailable", 503);
    api.routes.previewJobClose = () => bad("service_unavailable", 503);
  };
  beforeEach(() => {
    tech = { techId: OWNER, techName: "Olive" };
    const outbox = {
      save: async () => undefined,
      list: async () => [],
      snapshot: () => [],
      rounds: { run: async () => ({}) },
      device: null,
    };
    phone.list = { outbox, items: [], ready: true, broken: 0 };
  });

  it("Given the split was read before the signal went, then the usual done page shows it, with one line that it sends by itself", async () => {
    const page = await openPage();
    await fill(page, "cash");
    loseSignal();
    await page.press("Close job · $100.00");

    expect(page.text()).toContain("Closed and saved");
    expect(page.text()).toContain("Customer paid | $100.00 | You keep | $35.00");
    expect(page.words()).toContain(
      "No signal right now. It sends by itself when you're back online.",
    );
    expect(page.has("MascotCheer")).toBe(true);
    expect(page.canPress("Next job")).toBe(true);
  });

  it("Given no signal from the start, then it shows what the customer paid, says when the split comes, and makes up no split", async () => {
    seen.businesses = { [BUSINESS]: [...ACTIONS, "balance.view_own"] };
    loseSignal();
    const page = await openPage();
    await fill(page, "cash");
    await page.press("Close job · $100.00");

    expect(page.text()).toContain("Closed and saved");
    expect(page.text()).toContain("Customer paid | $100.00");
    expect(page.words()).toContain("What you keep shows in Money once it's sent.");
    expect(page.text()).not.toContain("You keep |");
  });

  it("Given the owner's own job and no split read, then no word says their part comes later: they have none", async () => {
    seen.businesses = { [BUSINESS]: [...ACTIONS, "balance.view_own", "balance.view_all"] };
    loseSignal();
    const page = await openPage();
    await fill(page, "cash");
    await page.press("Close job · $100.00");

    expect(page.words()).not.toContain("What you keep shows in Money once it's sent.");
  });
});
