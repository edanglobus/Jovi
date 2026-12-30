// Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle (B670), design/v4/job-by-link/phone-12-jobs-to-settle.png and
// phone-13-all-settled.png: the row in Money and the list. The real routes, screens and hooks run on a fake
// API. Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
// Assumed: a button that repeats on the page is named by `aria-label` ("Settle up with Dani",
// "Mark paid for Oak Cafe"), and Mark paid asks the way with `ChoiceChips`, then "Confirm".
import { getJobsToSettle, type JobsToSettle, type JobToSettle } from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  backToFront,
  bad,
  fakeRoutes,
  good,
  leave,
  never,
  open,
  type Page,
  seen,
  settle,
  signInAs,
  start,
} from "../../../test/screen.fake";
import MoneyRoute from "../../app/(tabs)/money";

const shown = vi.hoisted(() => ({ isNewLook: false }));
vi.mock("../appearance", () => ({ useIsNewLook: () => shown.isNewLook }));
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
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../brand", async () => (await import("../../../test/screen.fake")).brand());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../invoices", async () => (await import("../../../test/screen.fake")).invoices());
// Money's other parts are their own features and have their own tests.
vi.mock("../insights", () => ({ EarnedThisWeek: () => null }));
vi.mock("./components/LookBack", () => ({ LookBack: () => null }));
vi.mock("../business-settings", () => ({ useSettleUpWeekday: () => undefined }));

const NOW = "2026-12-22T20:10:00.000Z";
const A = "0193b6a0-7c00-7000-8000-00000000000a";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a3";
const INVOICE = "0193b6a0-7c00-7000-8000-000000000901";
const INVOICE_2 = "0193b6a0-7c00-7000-8000-000000000902";
const ALL = [
  "balance.view_own",
  "balance.view_all",
  "settlement.manage",
  "job.close",
  "job.view_all",
  "customer.view",
];
const without = (action: string) => ALL.filter((one) => one !== action);
const PRIVATE = ["Oak Cafe", "James Carter", "$310.00"];

let nextJob = 0;
function job(customerName: string, cents: number, parts: Partial<JobToSettle> = {}): JobToSettle {
  nextJob += 1;
  return {
    jobId: `0193b6a0-7c00-7000-8000-${String(nextJob).padStart(12, "0")}`,
    jobNumber: 1000 + nextJob,
    jobTypeName: "Rekey",
    customerName,
    address: "23 Pine Rd",
    closedAt: "2026-12-22T16:10:00.000Z",
    techId: DANI,
    techName: "Dani",
    techPercent: 35,
    settledAt: null,
    bothOpen: false,
    cents,
    owes: cents < 0 ? "tech" : "business",
    invoice: null,
    ...parts,
  };
}
const oak = () =>
  job("Oak Cafe", 32_000, {
    owes: "customer",
    invoice: { id: INVOICE, number: 1021, days: 14 },
  });
const graceCustomer = () =>
  job("Grace Kim", 9_500, {
    owes: "customer",
    invoice: { id: INVOICE_2, number: 1034, days: 3 },
  });
const daniJobs = () => [
  job("James Carter", -12_000),
  job("Sarah Miller", -9_250, { jobTypeName: "Lockout" }),
  job("Ana Lopez", -4_000),
  job("Paul Reed", -3_000),
  job("Omar Haddad", -1_750),
  job("Tom Becker", -1_000),
];
const carlosJobs = () => [
  job("Nina Shah", 3_800, { techId: CARLOS, techName: "Carlos" }),
  job("Leo Martin", 2_500, { techId: CARLOS, techName: "Carlos" }),
];

type Group = JobsToSettle["groups"][number];
const customers = (jobs: JobToSettle[], parts: Partial<Group> = {}): Group => ({
  kind: "customers",
  techId: null,
  techName: null,
  totalCents: jobs.reduce((sum, one) => sum + one.cents, 0),
  jobCount: jobs.length,
  settledAt: null,
  jobs,
  ...parts,
});
const techGroup = (
  techId: string,
  techName: string,
  jobs: JobToSettle[],
  parts: Partial<Group> = {},
): Group => ({
  kind: "tech",
  techId,
  techName,
  totalCents: jobs.reduce((sum, one) => sum + one.cents, 0),
  jobCount: jobs.length,
  settledAt: "2026-12-18T23:00:00.000Z",
  jobs,
  ...parts,
});

/** Throws when the API could not send it. */
const answerOf = (parts: Partial<JobsToSettle> = {}): JobsToSettle =>
  getJobsToSettle.response.schema.parse({
    counts: { all: 10, techs: 8, customers: 2 },
    totals: { techsOweCents: 31_000, youOweCents: 6_300, customersOweCents: 41_500 },
    groups: [
      customers([oak(), graceCustomer()]),
      techGroup(DANI, "Dani", daniJobs()),
      techGroup(CARLOS, "Carlos", carlosJobs()),
    ],
    ...parts,
  });
const settledAll = () =>
  answerOf({
    counts: { all: 0, techs: 0, customers: 0 },
    totals: { techsOweCents: 0, youOweCents: 0, customersOweCents: 0 },
    groups: [],
  });

let now: JobsToSettle;
let api: ReturnType<typeof fakeRoutes>;

const balance = { techId: DANI, techName: "Dani", balanceCents: -31_000, jobs: 6, settledAt: null };
const routes = () => ({
  getJobsToSettle: () => good(now),
  getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
  listBalances: () => good({ balances: [balance] }),
});

beforeEach(async () => {
  shown.isNewLook = false;
  await start(NOW);
  signInAs(seen.userId);
  seen.businesses = { [A]: ALL };
  now = answerOf();
  api = fakeRoutes(routes());
});
afterEach(async () => {
  await leave();
  // The settle desk (`use-settle.ts`) lives until its person leaves, with the query client it was made with.
  signInAs(null);
  (seen.client as QueryClient).clear();
  vi.useRealTimers();
});

/** A variable path, so the route that is not built yet fails each test, not the file. */
const ROUTE = "../../app/jobs-to-settle/[businessId]";
async function openList() {
  const route = (await import(/* @vite-ignore */ ROUTE)) as { default: unknown };
  return open(route.default, { businessId: A });
}
const openMoney = () => open(MoneyRoute);

/** Presses the button named so, as a screen reader finds it; a disabled one does nothing. */
const spoken = (page: Page, name: string) =>
  page
    .all()
    .find(
      ({ props }) => props["aria-label"] === name || props.accessibilityLabel === name || undefined,
    )?.props;
async function pressSpoken(page: Page, name: string) {
  const props = spoken(page, name);
  if (!props) throw new Error(`nothing is named "${name}": ${page.text()}`);
  if (!props.disabled) (props.onPress as () => void)();
  await settle();
}
/** Where each text first shows, to see the order. */
const inOrder = (page: Page, ...texts: string[]) => {
  const at = texts.map((text) => page.text().indexOf(text));
  expect(at).not.toContain(-1);
  expect(at).toEqual([...at].sort((a, b) => a - b));
};

describe("the row in Money", () => {
  it('Given open jobs, when Money opens, then one row says "10 jobs to settle", between the total and Settle up', async () => {
    const page = await openMoney();

    inOrder(page, "Techs owe you", "10 jobs to settle", "With techs and customers", "Settle up");
    expect(api.asked("getJobsToSettle")[0]?.query).toEqual({ businessId: A });
  });

  it("Given the row, when it is pressed, then the list opens for that business", async () => {
    const page = await openMoney();

    await page.press("10 jobs to settle");

    expect(seen.router.push).toHaveBeenCalledWith(`/jobs-to-settle/${A}`);
  });

  it('Given no open money, when Money opens, then the row says "All settled" and still opens the list', async () => {
    now = settledAll();
    const page = await openMoney();

    await page.press("Jobs to settle");

    expect(page.text()).toContain("All settled");
    expect(seen.router.push).toHaveBeenCalledWith(`/jobs-to-settle/${A}`);
  });

  it("Given a caller without `balance.view_all`, then there is no row and no list, and nothing is asked", async () => {
    seen.businesses = { [A]: ["balance.view_own", "job.close"] };

    const money = await openMoney();
    const list = await openList();

    expect(money.text()).not.toMatch(/to settle/i);
    expect(list.text()).not.toContain("Oak Cafe");
    expect(api.asked("getJobsToSettle")).toEqual([]);
  });
});

describe("the list", () => {
  it("Given open jobs, then customers come first and each tech has a group that says who owes and since when", async () => {
    const page = await openList();

    expect(page.text()).toContain("Jobs to settle");
    expect(page.text()).toContain("A job leaves this list when it's settled");
    expect(page.chips()).toEqual(["All 10", "Techs 8", "Customers 2"]);
    inOrder(
      page,
      "Customers owe you",
      "$415.00",
      "Oak Cafe",
      "Dani owes $310.00",
      "6 jobs since Fri, Dec 18",
      "James Carter",
      "You owe Carlos $63.00",
      "2 jobs since Fri, Dec 18",
      "Nina Shah",
    );
  });

  it("Given a job of each kind, then a customer's says the amount and the wait, and a tech's the job, day, amount and who owes", async () => {
    const page = await openList();

    for (const text of [
      "$320.00 · 14 days",
      "$95.00 · 3 days",
      "Rekey · today",
      "$120.00",
      "owes you",
      "$38.00",
      "you owe",
    ]) {
      expect(page.words()).toContain(text);
    }
  });

  it("Given the filter, when Techs or Customers is picked, then only those groups show", async () => {
    const page = await openList();

    await page.pick("Customers 2");
    const customersOnly = page.text();
    await page.pick("Techs 8");
    const techsOnly = page.text();
    await page.pick("All 10");

    expect(customersOnly).toContain("Oak Cafe");
    expect(customersOnly).not.toContain("Dani owes");
    expect(techsOnly).toContain("Dani owes $310.00");
    expect(techsOnly).not.toContain("Oak Cafe");
    expect(page.text()).toContain("Oak Cafe");
    expect(page.text()).toContain("Dani owes $310.00");
  });

  it.each([
    ["Customers 2", () => [techGroup(DANI, "Dani", daniJobs())], "Dani owes $310.00"],
    ["Techs 8", () => [customers([oak()])], "Oak Cafe"],
  ])(
    "Given the filter %s, when its last group leaves, then All is on and the others show",
    async (name, groups, left) => {
      const page = await openList();
      await page.pick(name);

      now = answerOf({ groups: groups() });
      await backToFront("screen");

      const chips = page.all().find(({ type }) => type === "FilterChips")?.props.chips;
      expect(page.text()).toContain(left);
      expect(chips).toContainEqual(expect.objectContaining({ id: "all", on: true }));
    },
  );

  it("Given a removed person, an erased customer and a group of a kind the app doesn't know, then the first two are named so and the group is skipped", async () => {
    now = answerOf({
      groups: [
        {
          ...techGroup(DANI, "x", [job("x", -500, { customerName: null, address: null })]),
          techName: null,
        },
        { ...techGroup(CARLOS, "Zed", [job("Zed's customer", 100)]), kind: "pay_to_set" },
      ],
    });

    const page = await openList();

    expect(page.text()).toContain("Removed person owes $5.00");
    expect(page.text()).toContain("Removed customer");
    expect(page.text()).not.toContain("Zed");
  });

  it("Given a customer who was saved with no name, then the job is named by its number, not as a removed customer", async () => {
    now = answerOf({
      groups: [techGroup(DANI, "Dani", [job("x", -500, { customerName: null })])],
    });

    const page = await openList();

    expect(page.text()).toMatch(/Job \d+/);
    expect(page.text()).not.toContain("Removed customer");
  });

  it('Given no open money, when the list opens, then it says "All settled"', async () => {
    now = settledAll();

    const page = await openList();

    expect(page.words()).toContain("All settled");
    expect(page.words()).toContain("New jobs show here when they close.");
    expect(page.chips()).toEqual([]);
    expect(page.text()).not.toContain("$0.00");
  });

  it("Given the list is on its way, then it says it is loading", async () => {
    api.routes.getJobsToSettle = never;

    const page = await openList();

    expect(page.text()).toMatch(/Loading/);
    expect(page.text()).not.toContain("All settled");
  });

  it("Given the list fails, then it says so and Try again reads it", async () => {
    api.routes.getJobsToSettle = () => bad("internal_error", 500);
    const page = await openList();
    const error = page.text();
    api.routes.getJobsToSettle = () => good(now);

    await page.press("Try again");

    expect(error).toContain("We couldn't load the jobs to settle.");
    expect(error).not.toContain("All settled");
    expect(page.text()).toContain("Oak Cafe");
  });
});

describe("more jobs", () => {
  it('Given a tech with 6 jobs, then 2 show and "4 more jobs" shows the rest', async () => {
    const page = await openList();
    const before = page.text();

    await page.press("4 more jobs");

    expect(before).toContain("Sarah Miller");
    expect(before).not.toContain("Ana Lopez");
    expect(page.text()).toContain("Tom Becker");
    expect(page.canPress("4 more jobs")).toBe(false);
  });

  it("Given more than 50 jobs for a tech, then after the 50 the rest open on the tech's balance", async () => {
    const jobs = Array.from({ length: 50 }, (_, i) => job(`Customer ${i + 1}.`, -100));
    now = answerOf({ groups: [techGroup(DANI, "Dani", jobs, { jobCount: 62 })] });
    const page = await openList();

    await page.press("60 more jobs");
    const listed = page.text();
    await page.press("12 more jobs");

    expect(listed).toContain("Customer 50.");
    expect(seen.router.push).toHaveBeenCalledWith(`/balances/${A}/${DANI}`);
  });
});

describe("Settle up and Mark paid", () => {
  it("Given Settle up on a tech, when it is confirmed as today, then the balance seen is sent once and the list is read again", async () => {
    api.routes.closeSettlement = () => {
      now = answerOf({ groups: [customers([oak()])] });
      return good({ settlement: {} });
    };
    const page = await openList();

    await pressSpoken(page, "Settle up with Dani");
    const asked = page.text();
    const sentBefore = api.asked("closeSettlement").length;
    await page.press("Dani paid me $310.00");

    expect(asked).toContain("Dani gives you | $310.00");
    expect(sentBefore).toBe(0);
    expect(api.asked("closeSettlement")).toEqual([
      {
        body: { businessId: A, techId: DANI, seenBalanceCents: -31_000 },
        idempotencyKey: expect.any(String),
      },
    ]);
    expect(page.text()).not.toContain("Dani owes");
    expect(page.text()).toContain("Oak Cafe");
  });

  it("Given the balance changed since it was seen, when Settle up is confirmed, then it says so and shows the new one", async () => {
    api.routes.closeSettlement = () => {
      now = answerOf({ groups: [techGroup(DANI, "Dani", [job("James Carter", -500)])] });
      return bad("balance_changed", 409);
    };
    const page = await openList();

    await pressSpoken(page, "Settle up with Dani");
    await page.press("Dani paid me $310.00");

    expect(page.text()).toContain("The balance changed");
    expect(page.text()).toContain("Dani owes $5.00");
  });

  it("Given Mark paid, when the way is picked and confirmed, then the invoice is marked paid and the job leaves", async () => {
    api.routes.payInvoice = () => {
      now = answerOf({ groups: [customers([graceCustomer()])] });
      return good({ invoice: { status: "paid", number: 1021 } });
    };
    const page = await openList();

    await pressSpoken(page, "Mark paid for Oak Cafe");
    const asked = page.text();
    const sentBefore = api.asked("payInvoice").length;
    await page.pick("Cash");
    await page.press("Confirm");

    expect(asked).toContain("Mark invoice 1021 for $320.00 as paid?");
    expect(asked).toContain("This charges nothing and changes no split or balance.");
    expect(sentBefore).toBe(0);
    expect(api.asked("payInvoice")).toEqual([
      {
        params: { invoiceId: INVOICE },
        body: { businessId: A, paymentMethod: "cash" },
        idempotencyKey: expect.any(String),
      },
    ]);
    expect(page.text()).not.toContain("Oak Cafe");
    expect(page.text()).toContain("Grace Kim");
  });

  it("Given Mark paid got no answer, when it is confirmed again, then the same key is sent", async () => {
    api.routes.payInvoice = () => bad("service_unavailable");
    const page = await openList();
    await pressSpoken(page, "Mark paid for Oak Cafe");
    await page.pick("Cash");

    await page.press("Confirm");
    await page.press("Confirm");

    const keys = api.asked("payInvoice").map((one) => one as { idempotencyKey?: string });
    expect(keys).toHaveLength(2);
    expect(keys[1]?.idempotencyKey).toBe(keys[0]?.idempotencyKey);
  });
});

describe("Mark paid that failed", () => {
  const UNSURE = "We can't tell if this worked. Check your connection and try again.";

  async function payInto(route: () => unknown) {
    api.routes.payInvoice = route;
    const page = await openList();
    await pressSpoken(page, "Mark paid for Oak Cafe");
    await page.pick("Cash");
    await page.press("Confirm");
    return page;
  }

  it.each([
    ["the API can't be reached", () => bad("service_unavailable")],
    [
      "the call throws",
      () => {
        throw new Error("network");
      },
    ],
  ])(
    "Given no answer (%s), then it says it can't tell, and the list is read again",
    async (_, route) => {
      const page = await payInto(route);

      expect(page.text()).toContain(UNSURE);
      expect(page.text()).not.toContain("That didn't go through");
      expect(api.asked("getJobsToSettle").length).toBeGreaterThan(1);
      expect(page.canPress("Confirm")).toBe(true);
    },
  );

  it("Given an answer that it failed, then it says it didn't go through", async () => {
    const page = await payInto(() => bad("internal_error", 500));

    expect(page.text()).toContain("That didn't go through. Try again.");
    expect(page.text()).not.toContain(UNSURE);
  });

  it.each([
    ["invoice_paid", 409, "This invoice is already marked paid"],
    ["not_found", 404, "This invoice can't be marked paid any more"],
    ["permission_denied", 403, "You don't have access to do this"],
  ])(
    "Given it is refused (%s), then the check closes, the page says why, and the list is read again",
    async (code, status, why) => {
      const page = await payInto(() => bad(code, status));

      expect(page.text()).toContain(why);
      expect(page.text()).not.toContain("Mark invoice 1021");
      expect(api.asked("getJobsToSettle").length).toBeGreaterThan(1);
    },
  );

  it("Given a repeat that answers an invoice not paid any more, then the page says so, not that it is paid", async () => {
    const page = await payInto(() => good({ invoice: { status: "sent", number: 1021 } }));

    expect(page.text()).toContain("This invoice isn't marked paid any more");
    expect(page.text()).not.toContain("is marked paid");
  });
});

describe("permissions", () => {
  it("Given a caller without `settlement.manage`, then there is no Settle up", async () => {
    seen.businesses = { [A]: without("settlement.manage") };

    const page = await openList();

    expect(page.text()).toContain("Dani owes $310.00");
    expect(page.text()).not.toContain("Settle up");
    expect(spoken(page, "Mark paid for Oak Cafe")).toBeDefined();
  });

  it("Given a caller without `job.close`, then the customers group and its filter are left out", async () => {
    seen.businesses = { [A]: without("job.close") };
    now = answerOf({
      counts: { all: 8, techs: 8, customers: 0 },
      totals: { techsOweCents: 31_000, youOweCents: 6_300, customersOweCents: null },
      groups: [techGroup(DANI, "Dani", daniJobs())],
    });

    const page = await openList();

    expect(page.text()).toContain("Dani owes $310.00");
    expect(page.text()).not.toContain("Customers");
    expect(page.text()).not.toContain("Mark paid");
  });
});

describe("without signal", () => {
  async function loseSignal() {
    const page = await openList();
    await settle(5 * 60_000);
    seen.offline = true;
    for (const id of ["getJobsToSettle", "getBusinessTimeZone", "closeSettlement", "payInvoice"]) {
      api.routes[id] = () => bad("service_unavailable");
    }
    await backToFront("screen");
    return page;
  }

  it("Given a phone without signal, when the list opens, then the saved list shows with its time", async () => {
    const page = await loseSignal();

    for (const text of PRIVATE) expect(page.text()).toContain(text);
    expect(page.text()).toMatch(/Saved [^|]*2:10/);
  });

  it("Given a phone without signal, then the buttons don't send", async () => {
    const page = await loseSignal();

    await pressSpoken(page, "Settle up with Dani");
    if (page.canPress("Dani paid me $310.00")) await page.press("Dani paid me $310.00");
    await pressSpoken(page, "Mark paid for Oak Cafe");
    if (page.chips().includes("Cash")) await page.pick("Cash");
    if (page.canPress("Confirm")) await page.press("Confirm");

    expect(api.asked("closeSettlement")).toEqual([]);
    expect(api.asked("payInvoice")).toEqual([]);
  });
});

describe("a check that is open when the list gets old", () => {
  const WAYS_TO_GET_OLD = [
    ["the phone is offline", "service_unavailable", undefined, true],
    ["the list can't be read again", "internal_error", 500, false],
  ] as const;
  /** A read while the check stays open, as after a failed send. */
  async function readAgain() {
    void (seen.client as QueryClient).invalidateQueries();
    await settle();
  }
  /** Is the button there, and does a press do something? */
  const isOn = (page: Page, label: string) =>
    page
      .all()
      .some(
        ({ type, props, kids }) =>
          ["Action", "Button"].includes(type) && kids.includes(label) && !props.disabled,
      );
  async function getOld(code: string, status: number | undefined, offline: boolean) {
    seen.offline = offline;
    api.routes.getJobsToSettle = () => bad(code, status);
    await readAgain();
  }

  it.each(WAYS_TO_GET_OLD)(
    "Given Settle up is open, when %s, then it can't send until the list is read",
    async (_, code, status, offline) => {
      api.routes.closeSettlement = () => good({ settlement: {} });
      const page = await openList();
      await pressSpoken(page, "Settle up with Dani");

      await getOld(code, status, offline);
      const asked = page.text();
      const couldSend = isOn(page, "Dani paid me $310.00");
      seen.offline = false;
      api.routes.getJobsToSettle = () => good(now);
      await readAgain();

      expect(asked).toContain("Dani gives you | $310.00");
      expect(couldSend).toBe(false);
      expect(isOn(page, "Dani paid me $310.00")).toBe(true);
    },
  );

  it.each(WAYS_TO_GET_OLD)(
    "Given Mark paid is open with its way picked, when %s, then it can't send until the list is read",
    async (_, code, status, offline) => {
      const page = await openList();
      await pressSpoken(page, "Mark paid for Oak Cafe");
      await page.pick("Cash");

      await getOld(code, status, offline);
      const asked = page.text();
      const couldSend = isOn(page, "Confirm");
      seen.offline = false;
      api.routes.getJobsToSettle = () => good(now);
      await readAgain();

      expect(asked).toContain("Mark invoice 1021 for $320.00 as paid?");
      expect(couldSend).toBe(false);
      expect(isOn(page, "Confirm")).toBe(true);
    },
  );
});

describe("a refusal (B566)", () => {
  it.each(["not_found", "permission_denied", "no_business"])(
    "Given the list is refused (%s), when the next read gets no answer, then no name or amount shows",
    async (code) => {
      const page = await openList();
      const held = PRIVATE.every((text) => page.text().includes(text));

      api.routes.getJobsToSettle = () => bad(code, code === "not_found" ? 404 : 403);
      await backToFront("screen");
      const refused = page.text();
      api.routes.getJobsToSettle = () => bad("service_unavailable");
      await backToFront("screen");

      expect(held).toBe(true);
      for (const text of PRIVATE) {
        expect(refused).not.toContain(text);
        expect(page.text()).not.toContain(text);
      }
    },
  );

  it("Given the count in Money is refused, then the row drops its number, also when the next read gets no answer", async () => {
    const page = await openMoney();
    const held = page.text().includes("10 jobs to settle");

    api.routes.getJobsToSettle = () => bad("permission_denied", 403);
    await backToFront("screen");
    api.routes.getJobsToSettle = () => bad("service_unavailable");
    await backToFront("screen");

    expect(held).toBe(true);
    expect(page.text()).not.toContain("10 jobs to settle");
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Jobs on the phone" (B948)
describe("the list in the new look", () => {
  type Row = { title: string; end?: object; action?: { label: string; onPress: () => void } };
  const rowOf = (page: Page, title: string) =>
    (page.parts("JobRow") as unknown as Row[]).find((row) => row.title === title);

  it("Given open jobs, then a customer's row has Mark paid, a tech's has its money, and customers are red", async () => {
    shown.isNewLook = true;
    const page = await openList();

    expect(page.parts("GroupCard")[0]).toMatchObject({
      title: "Customers owe you",
      titleStep: "late",
    });
    expect(rowOf(page, "Oak Cafe")?.action).toMatchObject({
      label: "Mark paid",
      spoken: "Mark paid for Oak Cafe",
      disabled: false,
    });
    expect(rowOf(page, "James Carter")).toMatchObject({ end: { top: "$120.00" } });
    expect(rowOf(page, "James Carter")?.action).toBeUndefined();
  });
});
