// Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle (B670), design/v4/job-by-link/web-6-jobs-to-settle.png:
// the row in Money and the list, on a fake API (test/jobs-page.fake.tsx). Now is 2:10 PM, Tuesday
// Dec 22 2026, Chicago.
// Assumed markup: the filter is radios (`Segmented`); every word of a row is the own text of one element;
// Settle up is named "Settle up with <name>" and Mark paid "Mark paid for <customer>"; the Settle up
// confirm step and the Mark paid check are those of Money and Jobs; loading shows [data-skeleton].
import { getJobsToSettle, type JobsToSettle, type JobToSettle } from "@jovi/shared";
import type { ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askAgain,
  askInto500,
  OnAppClient,
  REFUSALS,
  refuse,
  seenSince,
  serverError,
  startAppClient,
} from "../../../test/after-refusal.fake";
import {
  A,
  api,
  auth,
  B,
  button,
  CARLOS,
  DANI,
  failed,
  host,
  later,
  lines,
  MIKE,
  never,
  ok,
  open,
  press,
  sentTo,
  setUp,
  shown,
  tearDown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { check, inCheck, pickWay } from "../../../test/mark-paid.fake";
import { MoneyPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const ALL = [
  "balance.view_own",
  "balance.view_all",
  "settlement.manage",
  "job.close",
  "job.view_all",
  "customer.view",
];
const without = (action: string) => ALL.filter((one) => one !== action);
const INVOICE = "0193b6a0-7c00-7000-8000-000000000901";
const INVOICE_2 = "0193b6a0-7c00-7000-8000-000000000902";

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
    jobTypeName: "Lock repair",
    address: "14 Main St",
    closedAt: "2026-12-08T18:00:00.000Z",
    settledAt: "2026-12-11T18:00:00.000Z",
    owes: "customer",
    invoice: { id: INVOICE, number: 1021, days: 14 },
  });
const graceCustomer = () =>
  job("Grace Kim", 9_500, {
    closedAt: "2026-12-19T20:50:00.000Z",
    techId: CARLOS,
    techName: "Carlos",
    bothOpen: true,
    owes: "customer",
    invoice: { id: INVOICE_2, number: 1034, days: 3 },
  });
const carlosJobs = () => [
  job("Grace Kim", 3_800, {
    jobTypeName: "Lock change",
    address: "7 Cedar Ct",
    closedAt: "2026-12-19T20:50:00.000Z",
    techId: CARLOS,
    techName: "Carlos",
    techPercent: 40,
    bothOpen: true,
  }),
  job("Leo Martin", 2_500, {
    closedAt: "2026-12-19T22:10:00.000Z",
    techId: CARLOS,
    techName: "Carlos",
    techPercent: 40,
  }),
];
/** 6 jobs that add up to the $310.00 Dani owes. */
const daniJobs = () => [
  job("James Carter", -12_000),
  job("Sarah Miller", -9_250, { jobTypeName: "Lockout", address: "12 Oak St" }),
  job("Ana Lopez", -4_000),
  job("Paul Reed", -3_000),
  job("Nina Shah", -1_750),
  job("Omar Haddad", -1_000),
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
    counts: { all: 9, techs: 8, customers: 2 },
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
/** The door, read as a record so the page that is not built yet fails each test, not the file. */
let Page: ComponentType;
let Money: ComponentType;

async function openList() {
  const door = (await import(".")) as unknown as Record<string, ComponentType | undefined>;
  const found = door.JobsToSettlePage;
  if (!found) throw new Error("The money door has no JobsToSettlePage yet");
  Page = found;
  await open(
    <OnAppClient>
      <Page />
    </OnAppClient>,
  );
}
async function openMoney() {
  Money = MoneyPage;
  await open(
    <OnAppClient>
      <Money />
    </OnAppClient>,
  );
}

const all = () => lines(document.body);
const radios = () => [...host.querySelectorAll<HTMLElement>('[role="radio"]')];
const radio = (name: string) => radios().find((one) => words(one) === name);
const moreOf = (name: string) =>
  [...host.querySelectorAll<HTMLElement>("button, a")].find((one) => words(one) === name);
const linkTo = (href: string) => host.querySelector<HTMLAnchorElement>(`a[href="${href}"]`);
/** Where each text first shows, to see the order. */
const inOrder = (...texts: string[]) => {
  const at = texts.map((text) => shown().indexOf(text));
  expect(at).not.toContain(-1);
  expect(at).toEqual([...at].sort((a, b) => a - b));
};

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: ALL };
  now = answerOf();
  api.answers = {
    getJobsToSettle: () => ok(now),
    listBalances: () =>
      ok({
        balances: [
          { techId: DANI, techName: "Dani", balanceCents: -31_000, jobs: 6, settledAt: null },
        ],
      }),
    listSettlements: () => ok({ items: [], nextCursor: null }),
    listFixRequests: () => ok({ items: [], nextCursor: null }),
  };
  startAppClient();
});
afterEach(tearDown);

describe("the row in Money", () => {
  it('Given open jobs, when Money opens, then one row says "9 jobs to settle" and opens the list', async () => {
    await openMoney();

    const row = linkTo("/money/to-settle");

    expect(words(row)).toContain("9 jobs to settle");
    expect(words(row)).toContain("With techs and customers");
    expect(sentTo("getJobsToSettle")[0]?.input.query).toEqual({ businessId: A });
    expect(button("Settle up with Dani")).toBeDefined();
  });

  it('Given no open money, when Money opens, then the row says "All settled" and still opens the list', async () => {
    now = settledAll();

    await openMoney();

    expect(words(linkTo("/money/to-settle"))).toContain("Jobs to settle");
    expect(words(linkTo("/money/to-settle"))).toContain("All settled");
  });

  it("Given a caller without `balance.view_all`, then there is no row and no list, and nothing is asked", async () => {
    auth.businesses = { [A]: ["balance.view_own", "job.close"] };

    await openMoney();
    const row = linkTo("/money/to-settle");
    await openList();

    expect(row).toBeNull();
    expect(shown()).toContain("No access to money");
    expect(shown()).not.toContain("Oak Cafe");
    expect(sentTo("getJobsToSettle")).toEqual([]);
  });
});

describe("the list", () => {
  it("Given open jobs, then the head says how many, with the three totals and the way back to Money", async () => {
    await openList();

    expect(words(host.querySelector("h1"))).toBe("Jobs to settle");
    expect(all()).toContain("9 jobs. A job leaves this list when it's settled.");
    inOrder("Techs owe you", "$310.00", "Customers owe you", "$415.00", "You owe", "$63.00");
    expect(words(linkTo("/money"))).toContain("Money");
    expect(radios().map(words)).toEqual(["All 9", "Techs 8", "Customers 2"]);
  });

  it("Given open jobs, then customers come first and each tech has a group that says who owes and since when", async () => {
    await openList();

    inOrder("Oak Cafe", "Dani owes $310.00", "James Carter", "You owe Carlos $63.00", "Leo Martin");
    expect(all()).toContain("6 jobs since Fri, Dec 18");
    expect(all()).toContain("2 jobs since Fri, Dec 18");
  });

  it("Given a customer's job, then its row has the invoice, the wait, who did it and if that is settled", async () => {
    await openList();

    for (const text of [
      "Oak Cafe",
      "Lock repair · 14 Main St",
      "Settled Dec 11",
      "Tue, Dec 8",
      "Waiting 14 days",
      "$320.00",
      "Invoice 1021",
      "Not settled",
      "Waiting 3 days",
    ]) {
      expect(all()).toContain(text);
    }
  });

  it("Given a tech's job, then its row has the job, the share kept, the day and time, the amount and who owes it", async () => {
    await openList();

    for (const text of [
      "James Carter",
      "Rekey · 23 Pine Rd",
      "Keeps 35%",
      "Today",
      "10:10 AM",
      "$120.00",
      "Owes you",
      "$38.00",
      "You owe",
      "Sat, Dec 19",
      "Customer owes you too",
    ]) {
      expect(all().map((one) => one.replace(/\u202f/g, " "))).toContain(text);
    }
  });

  it("Given the filter, when Techs or Customers is picked, then only those groups show, and All brings both back", async () => {
    await openList();

    await press(radio("Customers 2"));
    const customersOnly = shown();
    await press(radio("Techs 8"));
    const techsOnly = shown();
    await press(radio("All 9"));

    expect(customersOnly).toContain("Oak Cafe");
    expect(customersOnly).not.toContain("Dani owes");
    expect(techsOnly).toContain("Dani owes $310.00");
    expect(techsOnly).not.toContain("Oak Cafe");
    expect(shown()).toContain("Oak Cafe");
    expect(shown()).toContain("Dani owes $310.00");
  });

  it.each([
    ["Customers 2", () => [techGroup(DANI, "Dani", daniJobs())], "Dani owes $310.00"],
    ["Techs 8", () => [customers([oak()])], "Oak Cafe"],
  ])(
    "Given the filter %s, when its last group leaves, then All is on and the others show",
    async (name, groups, left) => {
      await openList();
      await press(radio(name));

      now = answerOf({ groups: groups() });
      await askAgain();

      expect(shown()).toContain(left);
      expect(radio("All 9")?.getAttribute("aria-checked")).toBe("true");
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

    await openList();

    expect(shown()).toContain("Removed person owes $5.00");
    expect(shown()).toContain("Removed customer");
    expect(shown()).not.toContain("Zed");
  });

  it('Given an owner\'s balance with no job behind it, then the group shows with Settle up, not "All settled"', async () => {
    now = answerOf({
      counts: { all: 0, techs: 0, customers: 0 },
      groups: [techGroup(DANI, "Dani", [], { totalCents: -1_200, settledAt: null })],
    });

    await openList();

    expect(shown()).toContain("Dani owes $12.00");
    expect(button("Settle up with Dani")).toBeDefined();
    expect(shown()).not.toContain("All settled");
  });

  it('Given no open money, when the list opens, then it says "All settled"', async () => {
    now = settledAll();

    await openList();

    expect(all()).toContain("All settled");
    expect(all()).toContain("New jobs show here when they close.");
    expect(radios()).toEqual([]);
    expect(shown()).not.toContain("$0.00");
  });

  it("Given the list is on its way, then it shows loading; given it fails, then Try again reads it", async () => {
    api.answers.getJobsToSettle = never;
    await openList();
    const loading = host.querySelector("[data-skeleton]") !== null;
    startAppClient();
    let answer: () => unknown = () => failed("internal_error");
    api.answers.getJobsToSettle = () => answer();
    await open(<p />);
    await openList();
    // The client's own 3 more tries take 1, 2 and 4 s.
    await wait(8_000);
    const error = shown();
    answer = () => ok(now);

    await press(button("Try again"));

    expect(loading).toBe(true);
    expect(error).toContain("Jobs to settle couldn't load");
    expect(shown()).toContain("Oak Cafe");
  });
});

describe("more jobs", () => {
  it('Given a tech with 6 jobs, then 2 show and "4 more jobs" shows the rest', async () => {
    await openList();
    const before = shown();

    await press(moreOf("4 more jobs"));

    expect(before).toContain("Sarah Miller");
    expect(before).not.toContain("Ana Lopez");
    expect(shown()).toContain("Omar Haddad");
    expect(moreOf("4 more jobs")).toBeUndefined();
  });

  it("Given more than 50 jobs in a group, then after the 50 a tech's group links to the tech in Money and customers to Unpaid", async () => {
    const many = (count: number, make: (name: string) => JobToSettle) =>
      Array.from({ length: count }, (_, i) => make(`Customer ${i + 1}.`));
    now = answerOf({
      groups: [
        customers(
          many(50, (name) => ({ ...oak(), ...job(name, 100), invoice: oak().invoice })),
          { jobCount: 51 },
        ),
        techGroup(
          DANI,
          "Dani",
          many(50, (name) => job(`Tech's ${name}`, -100)),
          { jobCount: 62 },
        ),
      ],
    });
    await openList();

    await press(moreOf("49 more jobs"));
    await press(moreOf("60 more jobs"));

    expect(shown()).toContain("Tech's Customer 50.");
    expect(words(linkTo("/jobs?view=unpaid"))).toBe("1 more job");
    expect(words(linkTo(`/money?tech=${DANI}&business=${A}`))).toBe("12 more jobs");
  });

  it("Given that tech link, when Money reads its address, then it keeps the tech", async () => {
    const { moneySearch } = await import(".");

    const search = moneySearch({ tech: DANI, business: A });

    expect(search).toEqual({ tech: DANI, business: A });
  });
});

describe("Settle up and Mark paid", () => {
  it("Given Settle up on a tech, when it is confirmed as today, then the balance seen is sent once and the list is read again", async () => {
    api.answers.closeSettlement = () => {
      now = answerOf({ groups: [customers([oak()])] });
      return ok({ settlement: {} });
    };
    await openList();

    await press(button("Settle up with Dani"));
    const asked = shown();
    const sentBefore = sentTo("closeSettlement").length;
    await press(button("Dani paid me $310.00"));

    expect(asked).toContain("Dani gives you $310.00");
    expect(sentBefore).toBe(0);
    expect(sentTo("closeSettlement").map((one) => one.input)).toEqual([
      {
        body: { businessId: A, techId: DANI, seenBalanceCents: -31_000 },
        idempotencyKey: expect.any(String),
      },
    ]);
    expect(shown()).not.toContain("Dani owes");
    expect(shown()).toContain("Oak Cafe");
    expect(shown()).toContain("You and Dani are square");
  });

  // Spec: agent-os/specs/2026-12-27-1346-settle-like-people (B865)
  it('Given "square" shows, when Dani owes again, then it goes and does not come back', async () => {
    api.answers.closeSettlement = () => {
      now = answerOf({ groups: [customers([oak()])] });
      return ok({ settlement: {} });
    };
    await openList();
    await press(button("Settle up with Dani"));
    await press(button("Dani paid me $310.00"));
    const before = shown();

    now = answerOf({ groups: [techGroup(DANI, "Dani", [job("James Carter", -500)])] });
    await askAgain();
    const after = shown();
    now = answerOf({ groups: [customers([oak()])] });
    await askAgain();

    expect(before).toContain("are square");
    expect(after).toContain("Dani owes $5.00");
    expect(after).not.toContain("are square");
    expect(shown()).not.toContain("are square");
  });

  it("Given the balance changed since it was seen, when Settle up is confirmed, then it says so and shows the new one", async () => {
    api.answers.closeSettlement = () => {
      now = answerOf({ groups: [techGroup(DANI, "Dani", [job("James Carter", -500)])] });
      return failed("balance_changed");
    };
    await openList();

    await press(button("Settle up with Dani"));
    await press(button("Dani paid me $310.00"));

    expect(shown()).toContain("The balance changed");
    expect(shown()).not.toContain("are square");
    expect(shown()).toContain("Dani owes $5.00");
  });

  it("Given Mark paid, when the way is picked and confirmed as today, then the invoice is marked paid and the job leaves", async () => {
    api.answers.payInvoice = () => {
      now = answerOf({ groups: [customers([graceCustomer()])] });
      return ok({ invoice: { status: "paid", number: 1021 } });
    };
    await openList();

    await press(button("Mark paid for Oak Cafe"));
    const asked = words(check());
    await pickWay("Cash");
    await press(inCheck("Confirm"));

    expect(asked).toContain("Mark invoice 1021 for $320.00 as paid?");
    expect(sentTo("payInvoice").map((one) => one.input)).toEqual([
      {
        params: { invoiceId: INVOICE },
        body: { businessId: A, paymentMethod: "cash" },
        idempotencyKey: expect.any(String),
      },
    ]);
    expect(shown()).not.toContain("Oak Cafe");
    expect(shown()).toContain("Grace Kim");
  });

  // Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
  it("Given a job closed as not paid, when Mark paid is pressed, then the job is paid with its price, not an invoice", async () => {
    const notPaid = { amountCents: 32_000, taxBasisPoints: null, taxCents: 0, totalCents: 32_000 };
    const row = { ...oak(), invoice: null, notPaid };
    now = answerOf({ groups: [customers([row])] });
    api.answers.markJobPaid = () => {
      now = answerOf({ groups: [] });
      return ok({});
    };
    await openList();

    await press(button("Mark paid for Oak Cafe"));
    const over = document.querySelector<HTMLElement>("[data-dialog]");
    await press(
      [...(over?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])].find(
        (one) => words(one) === "Card",
      ),
    );
    await press([...(over?.querySelectorAll("button") ?? [])].at(-1));

    expect(sentTo("markJobPaid").map((one) => one.input)).toMatchObject([
      {
        params: { jobId: row.jobId },
        body: { businessId: A, amountCents: 32_000, paymentMethod: "card", paidTo: "business" },
      },
    ]);
    expect(sentTo("payInvoice")).toHaveLength(0);
    expect(shown()).not.toContain("Oak Cafe");
  });
});

describe("another business", () => {
  const OF_A = ["Dani", "Oak Cafe", "$310.00", "$320.00", "1021", "The balance changed"];

  /** The person now has only business B, with one customer and one tech of its own. */
  async function switchToB() {
    now = answerOf({
      counts: { all: 2, techs: 1, customers: 1 },
      totals: { techsOweCents: 700, youOweCents: 0, customersOweCents: 800 },
      groups: [
        customers([job("Bea Fox", 800, { techName: "Zoe", owes: "customer" })]),
        techGroup(MIKE, "Zoe", [job("Uma Lee", -700, { techId: MIKE, techName: "Zoe" })]),
      ],
    });
    auth.businesses = { [B]: ALL };
    // The same page is drawn again with the new businesses, as the auth door does.
    await openList();
  }
  const expectOnlyB = () => {
    expect(shown()).toContain("Zoe owes $7.00");
    expect(OF_A.filter((text) => shown().includes(text))).toEqual([]);
  };

  it("Given an open Settle up, when the business changes, then it is gone and nothing is sent", async () => {
    await openList();
    await press(button("Settle up with Dani"));
    const asked = shown();

    await switchToB();
    const left = button("Dani paid me $310.00");
    if (left) await press(left);

    expect(asked).toContain("Dani gives you $310.00");
    expect(left).toBeUndefined();
    expect(sentTo("closeSettlement")).toEqual([]);
    expectOnlyB();
  });

  it("Given an open Mark paid with its way picked, when the business changes, then it is gone and nothing is sent", async () => {
    await openList();
    await press(button("Mark paid for Oak Cafe"));
    await pickWay("Cash");
    const asked = words(check());

    await switchToB();
    const left = inCheck("Confirm");
    if (left) await press(left);

    expect(asked).toContain("Mark invoice 1021 for $320.00 as paid?");
    expect(left).toBeUndefined();
    expect(sentTo("payInvoice")).toEqual([]);
    expectOnlyB();
  });

  it("Given a note about a changed balance, when the business changes, then the note is gone", async () => {
    api.answers.closeSettlement = () => failed("balance_changed");
    await openList();
    await press(button("Settle up with Dani"));
    await press(button("Dani paid me $310.00"));
    const noted = shown();

    await switchToB();

    expect(noted).toContain("The balance changed");
    expectOnlyB();
  });

  it("Given a Settle up on its way, when the business changes, then its answer says nothing and the new one can settle", async () => {
    const sent = later();
    api.answers.closeSettlement = () => sent.promise;
    await openList();
    await press(button("Settle up with Dani"));
    await press(button("Dani paid me $310.00"));

    await switchToB();
    await press(button("Settle up with Zoe"));
    const canConfirm = button("Zoe paid me $7.00")?.disabled === false;
    sent.answer(failed("balance_changed"));
    await wait(100);

    expect(canConfirm).toBe(true);
    expect(shown()).toContain("Zoe gives you $7.00");
    expectOnlyB();
  });
});

describe("permissions", () => {
  it("Given a caller without `settlement.manage`, then there is no Settle up", async () => {
    auth.businesses = { [A]: without("settlement.manage") };

    await openList();

    expect(shown()).toContain("Dani owes $310.00");
    expect(button("Settle up with Dani")).toBeUndefined();
    expect(shown()).not.toContain("Settle up");
    expect(button("Mark paid for Oak Cafe")).toBeDefined();
  });

  it("Given a caller without `job.close`, then the customers group, its total and its filter are left out", async () => {
    auth.businesses = { [A]: without("job.close") };
    now = answerOf({
      counts: { all: 8, techs: 8, customers: 0 },
      totals: { techsOweCents: 31_000, youOweCents: 6_300, customersOweCents: null },
      groups: [techGroup(DANI, "Dani", daniJobs())],
    });

    await openList();

    expect(shown()).toContain("Dani owes $310.00");
    expect(shown()).not.toContain("Customers");
    expect(shown()).not.toContain("Mark paid");
  });
});

describe("a refusal (B566)", () => {
  const PRIVATE = ["Oak Cafe", "James Carter", "Dani owes", "$310.00", "invoice 1021"];

  it.each(REFUSALS)(
    "Given the list is refused (%s), when the next read gets a 500, then no name or amount shows",
    async (code) => {
      await openList();
      await press(button("Mark paid for Oak Cafe"));
      const held = shown();

      const refused = await refuse((answer) => {
        api.answers.getJobsToSettle = answer;
      }, code);
      await askInto500((answer) => {
        api.answers.getJobsToSettle = answer;
      });

      for (const text of PRIVATE) expect(held).toContain(text);
      expect(refused.page).toContain("Jobs to settle couldn't load");
      expect(seenSince(PRIVATE)).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given an open Settle up, when the list is refused (%s), then its name and amount are gone, also after a 500",
    async (code) => {
      await openList();
      await press(button("Settle up with Dani"));
      const held = words(check());

      await refuse((answer) => {
        api.answers.getJobsToSettle = answer;
      }, code);
      const left = check();
      await askInto500((answer) => {
        api.answers.getJobsToSettle = answer;
      });

      expect(held).toContain("Dani gives you $310.00");
      expect(held).toContain("Dani");
      expect(left).toBeNull();
      expect(seenSince(["Dani", "$310.00"])).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given the count in Money is refused (%s), then the row drops its number, also after a 500",
    async (code) => {
      await openMoney();
      const held = shown().includes("9 jobs to settle");

      await refuse((answer) => {
        api.answers.getJobsToSettle = answer;
      }, code);
      await askInto500((answer) => {
        api.answers.getJobsToSettle = answer;
      });

      expect(held).toBe(true);
      expect(seenSince(["9 jobs to settle"])).toEqual([]);
    },
  );

  it("Given a held list, when a read gets a 500, then the list stays", async () => {
    await openList();

    api.answers.getJobsToSettle = serverError;
    await askAgain();
    await vi.advanceTimersByTimeAsync(8_000);

    expect(shown()).toContain("Oak Cafe");
  });
});

// B738: agent-os/specs/2026-12-26-0900-tax-on-top/b738.md
describe("a row to settle with tax", () => {
  // Dani's and Carlos's groups; the tech groups are settled on Fri, Dec 18 unless said.
  // Not `rowOf`: a row with no invoice has no button.
  const amountOf = (name: string) => {
    const row = [...host.querySelectorAll("tbody tr")].find((one) => words(one).includes(name));
    const cell = row?.querySelectorAll("td")[3];
    if (!cell) throw new Error(`No row for "${name}"`);
    return lines(cell);
  };
  const listed = (dani: JobToSettle[], carlos: JobToSettle[] = []) =>
    answerOf({
      groups: [
        techGroup(DANI, "Dani", dani),
        techGroup(CARLOS, "Carlos", carlos, { settledAt: null }),
      ],
    });

  it('W10. Given a tech who owes for a taxed job, then its row says "Owes you · includes $8.00 tax" and the amount is as before', async () => {
    now = listed(
      [job("James Carter", -6_800, { taxCents: 800 })],
      // Never settled up: the close is still open, whenever it was.
      [job("Leo Martin", -6_800, { taxCents: 800, closedAt: "2026-12-01T16:00:00.000Z" })],
    );

    await openList();

    const said = ["$68.00", "Owes you · includes $8.00 tax"];
    expect(amountOf("James Carter")).toEqual(said);
    expect(amountOf("Leo Martin")).toEqual(said);
  });

  it("W12. Given a taxed job where you owe the tech, or one closed before the tech's last settle-up, then its row says nothing of tax", async () => {
    // A group shows its first two rows, so the third job is Carlos's.
    now = listed(
      [
        job("Ana Lopez", 4_000, { taxCents: 800 }),
        job("Paul Reed", -1_000, { taxCents: 800, closedAt: "2026-12-17T16:00:00.000Z" }),
      ],
      // Never settled up, so this one does say it.
      [job("Nina Shah", -6_800, { taxCents: 800 })],
    );

    await openList();

    expect(amountOf("Ana Lopez")).toEqual(["$40.00", "You owe"]);
    expect(amountOf("Paul Reed")).toEqual(["$10.00", "Owes you"]);
    expect(amountOf("Nina Shah")).toEqual(["$68.00", "Owes you · includes $8.00 tax"]);
  });

  it("W3. Given a taxed job open with the tech and with the customer, when the list opens, then the tech's row names the job's tax and the customer's row the invoice's", async () => {
    const tech = job("James Carter", -10_800, { taxCents: 800, bothOpen: true });
    const customer: JobToSettle = {
      ...tech,
      cents: 10_500,
      owes: "customer",
      invoice: { id: INVOICE, number: 1042, days: 3, taxCents: 500 },
    };
    now = answerOf({ groups: [customers([customer]), techGroup(DANI, "Dani", [tech])] });

    await openList();

    const amounts = [...host.querySelectorAll("tbody tr")]
      .filter((row) => words(row).includes("James Carter"))
      .map((row) => {
        const cell = row.querySelectorAll("td")[3];
        return cell ? lines(cell) : [];
      });
    expect(amounts).toEqual([
      ["$105.00", "Invoice 1042 · includes $5.00 tax"],
      ["$108.00", "Owes you · includes $8.00 tax"],
    ]);
  });
});
