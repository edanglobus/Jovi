// Spec: agent-os/specs/2026-12-24-0143-phone-insights (B461): what Insights, its four parts and the first jobs
// show. One tech: tech-insights.test.ts. The reads: owner-reads.test.ts. Assumed door of insights.ts:
//   insightsLookBack(businesses): its row in Look back, or null
//   insightsAccess(businesses): { businessId, canAddJob, canCall, canSeeCustomers } of the first business by id with
//     `analytics.view_all`, or null
//   insightsPage({ read, month, current, canOpen, canAddJob, now }), all the page shows. `read` is own-pay.ts's Read;
//     month: the one asked, null for the running one; current: the running month once known
//   gives { month { label, previous, next } | null, body } and body is, by `kind`:
//     loading { text }, refused { text }, failed { text, retry },
//     month { stale, kept, numbers, went, jobTypes, techs, busy, parts }: a card that is not there is null, parts []
//     first { stale, kept, jobs, next { title, done, of }, canAddJob }
//   partOf(part, month): "got-away" | "areas" | "sources" | "payments", or null: Insights shows
//   partPage({ part, read, month, canOpen }): { month (its name), body }, body of kind "part" { stale, title, rows }
//   A card has `title`, and `topic` when the title says something else. Chart props are packages/ui's
import { monthChoices, type OwnerInsights } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import { fakeRoutes, good, leave, open, seen, start } from "../../../test/screen.fake";
import InsightsRoute from "../../app/insights/index";
import { returningValue } from "./fake-customers";
import {
  blocksOf,
  CAR_KEY,
  DANI,
  decemberValue,
  finishedValue,
  LOCKOUT,
  MIKE,
  noJobYet,
  numbersOf,
  SAFE,
  threeJobs,
} from "./fake-owner";
import {
  insightsAccess,
  insightsLookBack,
  insightsPage,
  monthSoFar,
  partOf,
  partPage,
} from "./insights";
import { myMonthLookBack } from "./my-month";

// For the one test that opens the page; the others only call insights.ts.
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => ({
  ...(await import("../../../test/screen.fake")).ui(),
  HeatGrid: "HeatGrid",
  HeatLegend: "HeatLegend",
  OutlineChart: "OutlineChart",
}));
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());
const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const NOW = new Date("2026-12-22T18:00:00Z");

const pageOf = (data: OwnerInsights, parts: Record<string, unknown> = {}) =>
  insightsPage({
    read: { data, errorCode: null, isPending: false },
    month: null,
    current: null,
    canOpen: true,
    canAddJob: true,
    now: NOW,
    ...parts,
  });
/** The month's cards, once it was read. */
function cards(data: OwnerInsights) {
  const { body } = pageOf(data);
  if (body.kind !== "month") throw new Error(`the page is ${body.kind}`);
  return body;
}
function first(firstJobs: NonNullable<OwnerInsights["firstJobs"]>, parts = {}) {
  const page = pageOf(decemberValue({ firstJobs }), parts);
  if (page.body.kind !== "first") throw new Error(`the page is ${page.body.kind}`);
  return { ...page.body, month: page.month };
}
function part(id: "got-away" | "areas" | "sources" | "payments", data: OwnerInsights) {
  const read = { data, errorCode: null, isPending: false };
  const { body } = partPage({ part: id, read, month: null, canOpen: true });
  if (body.kind !== "part") throw new Error(`the page is ${body.kind}`);
  return body;
}
/** Every text of a part, without the names of its fields. */
const words = (one: unknown): string => {
  if (typeof one === "string") return one;
  return one && typeof one === "object" ? Object.values(one).map(words).join("\n") : "";
};
const numberOf = (data: OwnerInsights, label: string) =>
  cards(data).numbers?.find((one) => one.label === label);
const december = decemberValue();

describe("Insights", () => {
  // Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B997)
  it("Given the row in More, then it is the same amount as the first card; refused or not read yet, nothing", () => {
    const read = { errorCode: null, isPending: false };
    expect(monthSoFar({ ...read, data: december })).toBe("$10,474 this month");
    expect(monthSoFar({ ...read, data: undefined, isPending: true })).toBeNull();
  });

  it("Given Insights, then the first card is what the owner kept", () => {
    const [firstCard] = Object.entries(cards(december)).filter(
      ([, one]) => one && typeof one === "object",
    );

    // Only it is tinted: owner-screens.test.ts.
    expect(firstCard?.[0]).toBe("kept");
  });

  it('Given December 22 and 11 priced booked jobs, then it says "You kept this month", "$10,474" and "About $11,755 by December 31, with the 11 jobs already booked"', () => {
    const { kept } = cards(december);

    expect(kept).toMatchObject({
      topic: "You kept this month",
      title: "$10,474",
      line: "About $11,755 by December 31, with the 11 jobs already booked",
    });
    expect(kept.chart?.lines.map((one) => one.label)).toEqual(["December", "Booked", "November"]);
    expect(kept.chart?.marks?.find((mark) => mark.label === "Today")?.day).toBe(22);
  });

  it('Given booked jobs with no price, then it says they are not counted; given a finished month, then "You kept in November", no expected line, no booked line and no Today', () => {
    const expected = { keptCents: 1175500, jobsAdded: 11, jobsWithoutPrice: 2 };

    const unpriced = cards(decemberValue({ expected })).kept;
    const november = cards(finishedValue("2026-11")).kept;

    expect(unpriced.line).toMatch(/11 jobs already booked.*\b2\b.*\bprice\b.*not counted/s);
    expect(november).toMatchObject({ topic: "You kept in November", title: "$12,417" });
    expect(november.line ?? "").toBe("");
    expect(november.chart?.lines.map((one) => one.label)).toEqual(["November", "October"]);
    expect(words(november)).not.toMatch(/about|booked|today/i);
  });

  it("Given kept is below 0, then it reads with a minus, the line goes below 0 and its bars are empty", () => {
    const loss = numbersOf(50000, -12000, 30000, 3, 0);
    const { whereMoneyWent, jobTypes } = december;
    const data = decemberValue({
      numbers: loss,
      before: null,
      expected: null,
      keptByDay: {
        month: [
          { day: 1, keptCents: 0 },
          { day: 2, keptCents: 6000 },
          { day: 22, keptCents: -12000 },
        ],
        booked: [],
        before: [],
      },
      whereMoneyWent: {
        title: { kind: "nothing_kept" },
        months: whereMoneyWent.months.map((one, index) =>
          index === 5 ? { ...loss, month: one.month } : one,
        ),
        bestMonth: null,
      },
      jobTypes: {
        title: null,
        mostDoneIds: [],
        rows: jobTypes.rows.slice(0, 1).map((row) => ({ ...row, keptCents: -12000 })),
      },
    });

    const { kept, went, jobTypes: types } = cards(data);

    expect(kept.title).toMatch(/^[-−]\$120$/);
    const sizes = kept.chart?.lines[0]?.points.map(({ size }) => size) ?? [];
    expect(sizes).toHaveLength(3);
    expect(sizes[0]).toBeCloseTo(2 / 3);
    expect(sizes[1]).toBeCloseTo(1);
    expect(sizes[2]).toBeCloseTo(0);
    expect(went.columns.at(-1)?.bars.find((bar) => bar.tone === "solid")?.size).toBe(0);
    expect(types?.rows[0]).toMatchObject({ value: expect.stringMatching(/^[-−]\$120$/), size: 0 });
  });

  it('Given December 22, then Charged reads "$19,065" with "$16,260 by Nov 22"; a finished month says "in"; with no month before there is no such line', () => {
    const alone = decemberValue({
      before: null,
      keptByDay: { ...december.keptByDay, before: [] },
    });

    const charged = numberOf(december, "Charged");
    const finished = numberOf(finishedValue("2026-11"), "Charged");
    const noBefore = numberOf(alone, "Charged");

    expect(charged).toMatchObject({ value: "$19,065", line: "$16,260 by Nov 22" });
    expect(finished?.value).toBe("$21,935");
    expect(finished?.line).toMatch(/^\$20,800 in Oct/);
    expect(noBefore?.value).toBe("$19,065");
    expect(noBefore?.line).toBeUndefined();
  });

  it("Given Canceled, then its line is the rate as sent", () => {
    // A rate that is not canceled / closed: the phone must not work it out again.
    const numbers = { ...december.numbers, cancelRateBasisPoints: 1200 };

    const canceled = [december, decemberValue({ numbers })].map((one) => numberOf(one, "Canceled"));

    expect(canceled.map((one) => one?.value)).toEqual(["5", "5"]);
    expect(canceled[0]?.line).toMatch(/^5% of jobs/);
    expect(canceled[1]?.line).toMatch(/^12% of jobs/);
  });

  it('Given `kept_share` 5500, then "You keep $55 of every $100 you charge"; given `nothing_kept`, then it says so', () => {
    const wentWith = (title: OwnerInsights["whereMoneyWent"]["title"]) =>
      cards(decemberValue({ whereMoneyWent: { ...december.whereMoneyWent, title } })).went;

    const share = wentWith({ kind: "kept_share", keptBasisPoints: 5500 });
    const nothing = wentWith({ kind: "nothing_kept" });

    expect(share).toMatchObject({
      topic: "Where the money went",
      title: "You keep $55 of every $100 you charge",
    });
    expect(nothing.title).toMatch(/nothing/i);
    expect(nothing.title).not.toContain("$");
  });

  it("Given the six months, then each column stacks kept, techs' pay and parts, and its words say charged and all three", () => {
    const { went } = cards(december);

    expect(went.columns).toHaveLength(6);
    expect(went.legend?.map(({ label, tone }) => [label, tone])).toEqual([
      ["You kept", "solid"],
      ["Techs' pay", "striped"],
      ["Parts", "gray"],
    ]);
    went.columns.forEach(({ title, bars }, index) => {
      const month = december.whereMoneyWent.months[index];
      if (!month) throw new Error("no month");
      const amounts = [month.keptCents, month.techPayCents, month.partsCents];
      for (const cents of [month.chargedCents, ...amounts]) {
        expect(title).toContain(`$${(cents / 100).toLocaleString("en-US")}`);
      }
      expect(title).toMatch(/charged.*you kept.*techs' pay.*parts/is);
      expect(bars.map(({ tone }) => tone)).toEqual(["solid", "striped", "gray"]);
      const [kept = 0, pay = 0, parts = 0] = bars.map(({ size }) => size);
      expect(kept / pay).toBeCloseTo(month.keptCents / month.techPayCents);
      expect(kept / parts).toBeCloseTo(month.keptCents / month.partsCents);
      expect(kept + pay + parts).toBeLessThanOrEqual(1.0001);
    });
  });

  it("Given job types, then each says kept, its jobs and kept per job, in the API's order, and the best per job is marked in words too", () => {
    const { jobTypes } = cards(december);

    const rows = jobTypes?.rows ?? [];
    expect(rows.map(({ id }) => id)).toEqual(december.jobTypes.rows.map((row) => row.jobTypeId));
    expect(rows[0]).toMatchObject({ id: LOCKOUT, label: "Lockout", value: "$3,320" });
    expect(words(rows[0])).toMatch(/34 jobs/);
    expect(words(rows[0])).toMatch(/\$98 per job/);
    expect(rows.map((row) => row.lineEnd?.isBest === true)).toEqual(
      rows.map(({ id }) => id === SAFE),
    );
    expect(rows.map((row) => /\bbest\b/i.test(words(row)))).toEqual(
      rows.map(({ id }) => id === SAFE),
    );
    expect(jobTypes?.title).toMatch(/Safe opening keeps you 2\.8 times more per job/);
  });

  it("Given `not_enough_jobs`, `no_jobs` or a null title, then the card says so or shows only its topic, and names nobody", () => {
    const { jobTypes, techs, busyHours, areas, leadSources } = december;
    const titles = (title: { kind: "not_enough_jobs" | "no_jobs" }) => {
      const data = decemberValue({
        jobTypes: { ...jobTypes, title },
        techs: techs && { ...techs, title },
        busyHours: { ...busyHours, title },
        areas: { ...areas, title },
        leadSources: { ...leadSources, title },
      });
      const page = cards(data);
      const [types, people, busy] = [page.jobTypes, page.techs, page.busy];
      return [types, people, busy, part("areas", data), part("sources", data)].map(
        (one) => one?.title,
      );
    };
    const untitled = decemberValue({
      jobTypes: { ...jobTypes, title: null },
      areas: { ...areas, title: null },
    });

    const few = titles({ kind: "not_enough_jobs" });
    const none = titles({ kind: "no_jobs" });
    const topics = [cards(untitled).jobTypes, part("areas", untitled)];

    expect(few).toHaveLength(5);
    for (const title of few) expect(title).not.toMatch(/not enough|dani|carlos|lockout|austin/i);
    for (const title of none) expect(title).toMatch(/\bno jobs\b/i);
    expect(topics.map((one) => one?.title)).toEqual(["Job types", "What you kept, by area"]);
    expect(topics.map((one) => one?.topic)).toEqual([undefined, undefined]);
  });

  it("Given the owner taps a tech, then that tech's page opens, on the same month", () => {
    const [now, before] = [december, finishedValue("2026-11")].map((one) => cards(one).techs?.rows);

    expect(now?.[0]).toMatchObject({
      title: "Dani",
      amount: "$4,047",
      line: "32 jobs, $223 average",
      href: `/insights/techs/${DANI}?month=2026-12`,
    });
    expect(before?.[1]?.href).toBe(`/insights/techs/${MIKE}?month=2026-11`);
  });

  it('Given jobs closed with no tech, then that row says "Unassigned" and opens nothing; a removed tech reads "Removed person"', () => {
    const { techs } = december;
    if (!techs) throw new Error("the business's answer has techs");
    const noTech = { techId: null, name: null, ...numbersOf(10000, 6000, 0, 1, 0), best: [] };
    const rows = [...techs.rows.map((row) => ({ ...row, name: null })), noTech];

    const shown = cards(decemberValue({ techs: { ...techs, rows } })).techs?.rows ?? [];

    const removed = "Removed person";
    expect(shown.map(({ title }) => title)).toEqual([removed, removed, removed, "Unassigned"]);
    expect(shown.map(({ href }) => href !== null)).toEqual([true, true, true, false]);
    expect(shown.at(-1)?.amount).toBe("$60");
  });

  it('Given `busiest` Friday 16 to 20, then "Friday, 4 to 8 PM, is your busiest time"; `toHour` 24 reads 12 AM', () => {
    const late = { kind: "busiest", weekday: 5, fromHour: 20, toHour: 24, jobs: 9 } as const;
    const busyHours = { ...december.busyHours, title: { ...late, jobsInMonth: 3 } };

    const titles = [december, decemberValue({ busyHours })].map((one) => cards(one).busy);

    expect(titles[0]).toMatchObject({
      topic: "When customers need you",
      title: "Friday, 4 to 8 PM, is your busiest time",
    });
    expect(titles[1]?.title).toBe("Friday, 8 PM to 12 AM, is your busiest time");
  });

  it("Given the grid, then the days go Monday to Sunday, the hours start at 6 AM, and each block's jobs can be read", () => {
    const jobsIn = (weekday: number, hour: number) => 100 + weekday * 12 + hour / 2;
    const busyHours = { ...december.busyHours, blocks: blocksOf(jobsIn) };

    const { busy } = cards(decemberValue({ busyHours }));

    const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    const hours = [6, 8, 10, 12, 14, 16, 18, 20, 22, 0, 2, 4];
    expect(busy?.columns.map((day) => day.slice(0, 1))).toEqual(days.map((day) => day.slice(0, 1)));
    expect(busy?.rows).toHaveLength(12);
    expect(busy?.rows[0]?.label).toBe("6 AM");
    busy?.rows.forEach(({ cells }, row) => {
      expect(cells).toHaveLength(7);
      cells.forEach(({ title }, column) => {
        expect(title).toContain(days[column]);
        expect(title).toContain(`${jobsIn((column + 1) % 7, hours[row] ?? -1)} jobs`);
      });
    });
  });

  it("Given an answer whose numbers don't add up, then every number still shows as sent", () => {
    const odd = decemberValue({
      numbers: {
        chargedCents: 100100,
        keptCents: 200200,
        techPayCents: 300300,
        partsCents: 400400,
        jobsDone: 51,
        jobsCanceled: 52,
        averageCents: 500500,
        cancelRateBasisPoints: 100,
      },
      whereMoneyWent: {
        ...december.whereMoneyWent,
        months: december.whereMoneyWent.months.map((one) => ({
          ...one,
          chargedCents: 600600,
          keptCents: 700700,
          techPayCents: 800800,
          partsCents: 900900,
        })),
      },
      jobTypes: {
        ...december.jobTypes,
        rows: december.jobTypes.rows.map((row) => ({ ...row, keptPerJobCents: 110100 })),
      },
      payments: { ...december.payments, paidToTechsCents: 120100, paidToBusinessCents: 130100 },
      gotAway: {
        jobs: 9,
        quotedCents: 140100,
        jobsWithoutPrice: 0,
        byReason: [{ reason: "other", jobs: 1, quotedCents: 150100, jobsWithoutPrice: 0 }],
      },
    });

    const page = cards(odd);

    expect(page.kept.title).toBe("$2,002");
    expect(page.numbers?.map(({ value }) => value)).toEqual(["$1,001", "51", "$5,005", "52"]);
    for (const amount of ["$6,006", "$7,007", "$8,008", "$9,009"]) {
      expect(page.went.columns[0]?.title).toContain(amount);
    }
    expect(words(page.jobTypes?.rows[0])).toContain("$1,101");
    expect(words(part("payments", odd))).toMatch(/\$1,201/);
    expect(words(part("payments", odd))).toMatch(/\$1,301/);
    expect(words(part("got-away", odd))).toMatch(/9 jobs.*\$1,401.*\$1,501/s);
  });

  // Spec: agent-os/specs/2026-12-26-1610-phone-customers-back (B465).
  it("Given Insights, then the four parts stay as they are, and customers to call again are in the card over them", async () => {
    const page = cards(december);
    await start("2026-12-22T18:00:00.000Z");
    seen.businesses = { [A]: ["analytics.view_all", "customer.view"] };
    fakeRoutes({
      getOwnerInsights: () => good(december),
      getMoneyToActOn: () =>
        good({
          timeZone: "America/Chicago",
          unpaid: { title: { kind: "nothing_unpaid" }, invoices: 0, totalCents: 0, ages: [] },
          estimates: { title: { kind: "no_estimates" }, results: [] },
        }),
      getReturningCustomers: () => good(returningValue()),
      listMembers: () => good({ members: [] }),
    });

    const shown = await open(InsightsRoute);
    const groups = shown.parts("GroupCard").map(({ children }) => children);
    const titles = shown.rows().map(({ title }) => title);
    await leave();
    vi.useRealTimers();

    expect(page.parts).toHaveLength(4);
    expect(words(page)).not.toMatch(/call again|past customers/i);
    expect(groups).toHaveLength(2);
    expect(titles.slice(-4)).toEqual(page.parts.map(({ title }) => title));
    // Under Unpaid and Estimates; the techs stand between the card and the parts.
    expect(titles.slice(0, 3)).toEqual([
      "No customer owes you money",
      "No estimates sent yet",
      "6 customers to call again",
    ]);
  });
});

describe("the four parts", () => {
  const IDS = ["got-away", "areas", "sources", "payments"] as const;

  it("Given What got away, Areas, How they found you and How they paid, then each row's line is its card's title, and a tap opens its page on the same month", () => {
    const data = finishedValue("2026-11");

    const rows = cards(data).parts;

    expect(rows.map(({ title }) => title)).toEqual([
      "What got away",
      "Areas",
      "How they found you",
      "How they paid",
    ]);
    expect(rows.map(({ line }) => line)).toEqual(IDS.map((id) => part(id, data).title));
    expect(rows.map(({ href }) => href)).toEqual(
      IDS.map((id) => `/insights/parts/${id}?month=2026-11`),
    );
    expect(new Set(rows.map(({ line }) => line)).size).toBe(4);
  });

  it("Given What got away, then its page has a row per reason with jobs and the quoted price, and names jobs with no price; given 0 jobs, a calm line and no rows", () => {
    const gotAway: OwnerInsights["gotAway"] = {
      jobs: 5,
      quotedCents: 59500,
      jobsWithoutPrice: 2,
      byReason: [
        { reason: "found_someone_else", jobs: 3, quotedCents: 59500, jobsWithoutPrice: 0 },
        { reason: "customer_canceled", jobs: 2, quotedCents: 0, jobsWithoutPrice: 2 },
      ],
    };
    const nothing = { jobs: 0, quotedCents: 0, jobsWithoutPrice: 0, byReason: [] };

    const five = part("got-away", december);
    const unpriced = part("got-away", decemberValue({ gotAway }));
    const none = part("got-away", decemberValue({ gotAway: nothing }));

    expect(five.title).toMatch(/5 jobs.*\$1,125/);
    expect(five.rows.map(words)).toEqual([
      expect.stringMatching(
        /found someone else.*3 jobs.*\$595|found someone else.*\$595.*3 jobs/is,
      ),
      expect.stringMatching(/customer canceled.*2 jobs.*\$530|customer canceled.*\$530.*2 jobs/is),
    ]);
    expect(words(five)).not.toMatch(/no price/i);
    expect(words(unpriced)).toMatch(/\b2 jobs had no price/i);
    expect(words(unpriced.rows[1])).not.toContain("$");
    expect(none.rows).toEqual([]);
    expect(none.title).toMatch(/^no\b/i);
    expect(words(none)).not.toContain("$");
  });

  it('Given an area or source with a null name, then it is last and reads "No area" or "Not set"', () => {
    const { areas, leadSources } = december;
    const [area, source] = [areas.rows[0], leadSources.rows[0]];
    if (!area || !source) throw new Error("no rows");
    const data = decemberValue({
      areas: { ...areas, rows: [...areas.rows, { ...area, area: null }] },
      leadSources: { ...leadSources, rows: [...leadSources.rows, { ...source, leadSource: null }] },
    });

    const labels = (["areas", "sources"] as const).map((id) =>
      part(id, data).rows.map(({ label }) => label),
    );

    expect(labels).toEqual([
      ["Austin", "Cedar Park", "Round Rock", "No area"],
      ["Google", "Repeat", "Referral", "Not set"],
    ]);
  });

  it("Given How they paid, then what was paid to you and to your techs shows as sent, and a row per method", () => {
    const paid = part("payments", december);

    expect(words(paid)).toMatch(/Paid to you/);
    expect(words(paid)).toMatch(/Paid to your techs/);
    expect(words(paid)).toContain("$8,610");
    expect(words(paid)).toContain("$10,455");
    expect(paid.rows.map(({ label, value }) => [label, value])).toEqual([
      ["Card", "$10,455"],
      ["Cash", "$4,430"],
      ["Zelle", "$2,380"],
      ["Check", "$1,800"],
    ]);
  });

  it("Given a part that is none of the four, or a month that is no month, then Insights shows, not an empty page", () => {
    const good = IDS.map((id) => partOf(id, "2026-11"));
    const bad = [
      partOf("unpaid", "2026-11"),
      partOf("", undefined),
      partOf("areas", "2026-13"),
      partOf("areas", "soon"),
    ];

    expect(good).toEqual([...IDS]);
    expect(partOf("areas", undefined)).toBe("areas");
    // The screen draws Insights for null: owner-screens.test.ts.
    expect(bad).toEqual([null, null, null, null]);
  });
});

describe("first jobs", () => {
  it("Given fewer than 10 jobs ever, then the page shows the jobs and no charts, and no month arrows", () => {
    const page = first(threeJobs);

    expect(page.jobs?.rows).toHaveLength(3);
    expect(page.month).toBeNull();
    for (const card of ["went", "busy", "techs", "numbers", "parts"]) {
      expect(page).not.toHaveProperty(card);
    }
  });

  it('Given 3 jobs, then "You kept so far", "3 jobs, $575 charged", each with type, tech and day, and "7 more jobs and this page can compare" with 3 of 10 pieces full', () => {
    const { kept, jobs, next } = first(threeJobs);

    expect(kept).toMatchObject({
      topic: "You kept so far",
      title: "$318",
      line: "3 jobs, $575 charged",
    });
    expect(jobs?.title).toBe("Rekey kept you the most");
    expect(jobs?.rows.map(({ label, line, value }) => [label, line, value])).toEqual([
      ["Rekey", "Dani, Monday", "$130"],
      ["Lockout", "Mike, Sunday", "$98"],
      ["Lockout", "Dani, Saturday", "$90"],
    ]);
    expect(next).toMatchObject({
      title: "7 more jobs and this page can compare",
      done: 3,
      of: 10,
    });
  });

  it("Given `mostKeptJobId` null, then no job is named the most", () => {
    const { jobs } = first({ ...threeJobs, mostKeptJobId: null });

    expect(jobs?.title).toBe("Your first jobs");
    expect(words(jobs)).not.toMatch(/\bmost\b/i);
  });

  it('Given no job yet, then "$0", "Your line starts with the first closed job." and "10 closed jobs and this page can compare"', () => {
    const { kept, jobs, next } = first(noJobYet);

    // The outlines: owner-screens.test.ts, and silent in packages/ui.
    expect(kept).toMatchObject({
      title: "$0",
      line: "Your line starts with the first closed job.",
    });
    expect(jobs).toBeNull();
    expect(next).toMatchObject({
      title: "10 closed jobs and this page can compare",
      done: 0,
      of: 10,
    });
  });

  it("Given `job.create` in this business, then New job opens the New job sheet; without it there is no button", () => {
    const [may, mayNot] = [true, false].map((canAddJob) => first(threeJobs, { canAddJob }));
    const access = insightsAccess({ [A]: ["analytics.view_all", "job.create"] });
    const none = insightsAccess({ [A]: ["analytics.view_all"], [B]: ["job.create"] });

    expect([may?.canAddJob, mayNot?.canAddJob]).toEqual([true, false]);
    expect([access?.canAddJob, none?.canAddJob]).toEqual([true, false]);
  });
});

describe("month", () => {
  it("given the month picker, when it opens, then it offers the current month and the 11 before it", () => {
    const current = "2026-03";

    const choices = monthChoices(current);

    expect(choices).toEqual([
      "2026-03",
      "2026-02",
      "2026-01",
      "2025-12",
      "2025-11",
      "2025-10",
      "2025-09",
      "2025-08",
      "2025-07",
      "2025-06",
      "2025-05",
      "2025-04",
    ]);
  });

  it("Given the arrows, then the month before and after are asked, up to 11 back, and there is no next in the running month", () => {
    const shown = (month: string) =>
      pageOf(finishedValue(month), { month, current: "2026-12" }).month;

    expect(pageOf(december).month).toEqual({
      label: "December",
      previous: "2026-11",
      next: null,
    });
    expect(shown("2026-11")).toEqual({
      label: "November",
      previous: "2026-10",
      next: "2026-12",
    });
    expect(shown("2026-01")).toMatchObject({ previous: null, next: "2026-02" });
  });

  it('Given a month with nothing done or canceled, then "$0", "No finished jobs in October" and Where the money went show, and no other card', () => {
    const page = cards(finishedValue("2026-10", numbersOf(0, 0, 0, 0, 0)));

    expect(page.kept.title).toBe("$0");
    expect(page.kept.line).toBe("No finished jobs in October");
    expect(page.went.columns).toHaveLength(6);
    expect([page.numbers, page.jobTypes, page.techs, page.busy]).toEqual([null, null, null, null]);
    expect(page.parts).toEqual([]);
  });

  it("Given a chart, then each value can also be read as text, with a screen reader and without color", () => {
    const { kept, went, jobTypes, busy } = cards(december);

    const points = kept.chart?.lines.flatMap((line) => line.points) ?? [];
    expect(points.length).toBe(22 + 10 + 30);
    for (const { title } of points) expect(title).toContain("$");
    for (const { title } of went.columns) expect(title).toContain("$");
    for (const { value } of jobTypes?.rows ?? []) expect(value).toContain("$");
    for (const { cells } of busy?.rows ?? []) {
      for (const { title } of cells) expect(title).toMatch(/\d+ jobs?/);
    }
    expect(jobTypes?.rows.map(({ id }) => id)).toContain(CAR_KEY);
  });
});

describe("permissions", () => {
  const OWNER = ["analytics.view_all", "job.create", "team.manage"] as const;
  const TECH = ["balance.view_own"] as const;

  it("Given `analytics.view_all` in no business, then there is no Insights row in Look back, `/insights` and its pages say the person can't see it", () => {
    const businesses = { [A]: ["job.create"], [B]: ["balance.view_all"] } as never;
    const closed = { read: { data: undefined, errorCode: null, isPending: true }, canOpen: false };

    const row = insightsLookBack(businesses);
    const bodies = [
      pageOf(december, closed).body,
      partPage({ part: "areas", month: null, ...closed }).body,
    ];

    // Nothing is asked: owner-reads.test.ts.
    expect(row).toBeNull();
    expect(insightsLookBack({})).toBeNull();
    expect(insightsAccess(businesses)).toBeNull();
    expect(insightsLookBack({ [A]: OWNER } as never)).toMatchObject({
      title: "Insights",
      href: "/insights",
    });
    for (const body of bodies) {
      expect(body).toMatchObject({ kind: "refused", text: expect.stringMatching(/can't see/i) });
    }
  });

  it("Given `analytics.view_all` only in the second business, then Insights, New job, Call and customers are about that one", () => {
    const other = ["job.create", "team.manage", "customer.view"];

    const second = insightsAccess({ [A]: other, [B]: ["analytics.view_all"] } as never);
    const both = insightsAccess({
      [B]: ["analytics.view_all"],
      [A]: [...OWNER, "customer.view"],
    } as never);

    expect(second).toEqual({
      businessId: B,
      canAddJob: false,
      canCall: false,
      canSeeCustomers: false,
    });
    expect(both).toEqual({ businessId: A, canAddJob: true, canCall: true, canSeeCustomers: true });
  });

  it("Given a tech with an employer, then My month and My week work as before, and Insights is not there", () => {
    const businesses = { [A]: TECH } as never;

    const rows = [insightsLookBack(businesses), myMonthLookBack(businesses)];

    expect(rows).toEqual([null, expect.objectContaining({ href: "/my-month" })]);
    expect(insightsAccess(businesses)).toBeNull();
  });
});
