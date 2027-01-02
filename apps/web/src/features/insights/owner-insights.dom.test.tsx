// Spec: agent-os/specs/2026-12-23-0012-web-insights (B460): Insights and its first jobs. The page
// with its hooks in happy-dom on a small test router; the API and the signed in person are fakes.
// Assumed markup: test/insights-page.fake.tsx. One tech's page: tech-insights.dom.test.tsx.
import type { OwnerInsights } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  arrow,
  B,
  banner,
  button,
  changeBusinesses,
  endPage,
  failed,
  freshPage,
  goTo,
  heard,
  holding,
  isAbove,
  isArrowOff,
  keptCard,
  linkNamed,
  menuButtons,
  menuItems,
  names,
  number,
  numberMonths,
  OWNER,
  ok,
  openPage,
  payroll,
  press,
  read,
  reload,
  says,
  sentTo,
  shown,
  shownMonth,
  signIn,
  startPage,
  strip,
  texts,
  title,
  topic,
  topicRow,
  topicRows,
  url,
  words,
} from "../../../test/insights-page.fake";
import {
  blocksOf,
  DANI,
  decemberValue,
  finishedValue,
  LOCKOUT,
  noJobYet,
  numbersOf,
  threeJobs,
} from "../../../test/owner-insights.fake";
import { LinkProvider, NewJobOpener } from "../ui";
import * as insights from ".";

vi.mock("../../api", async () => (await import("../../../test/insights-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/insights-page.fake")).fakeAuth);

const openDrawer = vi.fn();
const open = (at = "/insights") =>
  openPage(
    {
      month: insights.InsightsPage,
      history: insights.ArchivePage,
      compare: insights.ComparePage,
      tech: () => <h1>One tech</h1>,
      shell: (page) => <NewJobOpener value={openDrawer}>{page}</NewJobOpener>,
      LinkProvider,
    },
    at,
  );
/** Every ask answers December with these parts changed. */
const answer = (parts: Partial<OwnerInsights>) => {
  api.answers.getOwnerInsights = () => ok(decemberValue(parts));
};
const usual = (input: Record<string, Record<string, unknown>>) => {
  const month = input.query?.month;
  return ok(
    typeof month === "string" && month !== "2026-12" ? finishedValue(month) : decemberValue(),
  );
};
const { numbers, whereMoneyWent, jobTypes, techs, busyHours, areas, leadSources, payments } =
  decemberValue();
if (!techs) throw new Error("the business's answer has techs");
const techRows = techs.rows;

const WHERE = "Where the money went";
const HOURS = "When customers need you";
const AWAY = "What got away";
const AREAS = "What you kept, by area";
const SOURCES = "How they found you";
const PAID = "How they paid";
const TOPICS = [WHERE, "Job types", "Your techs", HOURS, AWAY, AREAS, SOURCES, PAID];
const linksIn = (name: string) => [...(topic(name)?.querySelectorAll("a") ?? [])];
/** All a screen reader can say of a card, in one line. */
const said = (one: Element | undefined | null) => heard(one).join(" ");
const dollars = (cents: number) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
/** The column of a month: its label is seen, its words are heard. */
const column = (label: string) =>
  [...(topic(WHERE)?.querySelectorAll("li") ?? [])].find((one) => holding(label, one));

beforeEach(() => {
  startPage();
  vi.setSystemTime(new Date("2026-12-22T18:00:00Z"));
  openDrawer.mockClear();
  api.answers.getOwnerInsights = usual;
});
afterEach(endPage);

describe("insights: the month", () => {
  it("Given Insights, then the first card is what the person kept or earned, and only it is tinted", async () => {
    await open();

    const cards = [...document.querySelectorAll("section")];
    const isPlain = (one: Element) => one.classList.contains("bg-bg-card");
    expect(texts(cards[0])[0]).toBe("You kept this month");
    expect(texts(cards[0])).toContain("$10,474");
    expect(cards.length).toBeGreaterThan(TOPICS.length);
    expect(cards.map(isPlain)).toEqual(cards.map((_, index) => index > 0));
  });

  it('Given December 22, then the header reads "December 1 to 22"; given all of November, "November 1 to 30, …"', async () => {
    await open();
    const december = [title(), shown()];
    freshPage();

    await open("/insights?month=2026-11");

    expect(december[0]).toBe("Insights");
    expect(december[1]).toContain("December 1 to 22");
    expect(shown()).toContain("November 1 to 30");
  });

  it('Given 11 booked jobs with a price, then the card reads "About $11,755 by December 31, with the 11 jobs already booked"; given 1, "with the 1 job already booked"', async () => {
    await open();
    const eleven = read(keptCard());
    answer({ expected: { keptCents: 1057400, jobsAdded: 1, jobsWithoutPrice: 0 } });

    await reload();

    expect(eleven).toContain("About $11,755 by December 31, with the 11 jobs already booked");
    expect(read(keptCard())).toContain(
      "About $10,574 by December 31, with the 1 job already booked",
    );
  });

  // Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B1004)
  it("Given tax, when the kept money is pressed, then it is shown with the tax and says so; a second press goes back", async () => {
    answer({ keptWithTaxCents: 1_190_200, expectedWithTaxCents: 1_335_000 });
    await open();
    const money = () => keptCard()?.querySelector("button");
    const before = money()?.getAttribute("aria-label");

    await press(money());
    const withTax = texts(keptCard()).slice(0, 2);
    const expected = read(keptCard());
    await press(money());

    expect(before).toBe("You kept this month, $10,474. See it with tax");
    expect(withTax).toEqual(["You kept this month, with tax", "$11,902"]);
    expect(expected).toContain("About $13,350 by December 31");
    expect(money()?.getAttribute("aria-label")).toBe(before);
  });

  it("Given 2 booked jobs with no price, then the card also says they are not counted; given a finished month, then there is no expected line and no booked line in the chart", async () => {
    await open();
    const priced = read(keptCard());
    const legend = [holding("Booked", keptCard()), holding("November", keptCard())];
    answer({ expected: { keptCents: 1175500, jobsAdded: 11, jobsWithoutPrice: 2 } });
    await reload();
    const unpriced = read(keptCard());
    freshPage();
    api.answers.getOwnerInsights = usual;

    await open("/insights?month=2026-11");

    expect(legend.every(Boolean)).toBe(true);
    expect(priced).not.toMatch(/(not|n't) counted/i);
    expect(unpriced).toContain("with the 11 jobs already booked");
    expect(unpriced).toMatch(/\b2\b.*\bprice\b/i);
    expect(unpriced).toMatch(/(not|n't) counted/i);
    expect(read(keptCard())).toContain("$12,417");
    expect(read(keptCard())).not.toMatch(/About|already booked/);
    expect(holding("Booked", keptCard())).toBeUndefined();
  });

  it("Given no month before, then the chart has no line for it and no number has a line of it", async () => {
    await open();
    const withBefore = holding("November", keptCard());
    const { month, booked } = decemberValue().keptByDay;
    answer({ before: null, keptByDay: { month, booked, before: [] } });

    await reload();

    expect(withBefore).toBeDefined();
    expect(holding("November", keptCard())).toBeUndefined();
    expect(["Charged", "Jobs done", "Average job"].map(number)).toEqual([
      ["$19,065"],
      ["87"],
      ["$219"],
    ]);
    expect(number("Canceled")).toEqual(["5", "5% of jobs"]);
  });

  it("Given kept is below 0, then it reads with a minus and nothing breaks", async () => {
    const loss = numbersOf(50000, -12000, 30000, 3, 0);
    answer({
      numbers: loss,
      expected: { keptCents: -4000, jobsAdded: 1, jobsWithoutPrice: 0 },
      keptByDay: {
        month: [
          { day: 1, keptCents: 0 },
          { day: 22, keptCents: -12000 },
        ],
        booked: [
          { day: 22, keptCents: -12000 },
          { day: 31, keptCents: -4000 },
        ],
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
        rows: jobTypes.rows
          .slice(0, 1)
          .map((row) => ({ ...row, keptCents: -12000, keptPerJobCents: -4000 })),
      },
    });

    await open();

    expect(texts(keptCard())).toContain("−$120");
    expect(read(keptCard())).toContain("About −$40 by December 31");
    expect(texts(topicRow("Job types", "Lockout"))).toContain("−$120");
    expect(names(said(column("Dec so far")), "You kept", "−$120")).toBe(true);
    expect(document.body.innerHTML).not.toMatch(/NaN|Infinity|undefined|(width|height|size): ?-/);
  });

  it('Given `kept_share` 5500, then the title reads "You keep $55 of every $100 you charge"; given `nothing_kept`, then it says nothing was kept', async () => {
    const share = { kind: "kept_share", keptBasisPoints: 5500 } as const;
    answer({ whereMoneyWent: { ...whereMoneyWent, title: share } });
    await open();
    const kept = says(WHERE);
    answer({ whereMoneyWent: { ...whereMoneyWent, title: { kind: "nothing_kept" } } });

    await reload();

    expect(kept).toBe("You keep $55 of every $100 you charge");
    expect(says(WHERE)).toMatch(/nothing|didn't keep/i);
    expect(says(WHERE)).not.toContain("$");
  });

  it("Given the six months, then each column has kept, techs' pay and parts, and its words say charged and all three", async () => {
    await open();

    const labels = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec so far"];
    expect(labels.map((label) => column(label) !== undefined)).toEqual(labels.map(() => true));
    whereMoneyWent.months.forEach((month, index) => {
      const spoken = said(column(labels[index] as string));
      const values = {
        Charged: month.chargedCents,
        "You kept": month.keptCents,
        "Techs' pay": month.techPayCents,
        Parts: month.partsCents,
      };
      for (const [label, cents] of Object.entries(values)) {
        expect(names(spoken, label, dollars(cents)), `${label} in "${spoken}"`).toBe(true);
      }
    });
    for (const part of ["You kept", "Techs' pay", "Parts"]) {
      expect(holding(part, topic(WHERE)), `${part} in the legend`).toBeDefined();
    }
  });

  it('Given a running month, then its column is named "Dec so far"', async () => {
    await open();
    const running = [column("Dec so far"), column("Dec")];
    freshPage();

    await open("/insights?month=2026-11");

    expect(running[0]).toBeDefined();
    expect(running[1]).toBeUndefined();
    expect(column("Nov")).toBeDefined();
    expect(shown()).not.toContain("so far");
  });

  it('Given December 22, then Charged reads "$19,065" with "$16,260 by Nov 22"; given a finished month, the line reads "in" the month before', async () => {
    await open();
    const running = ["Charged", "Jobs done", "Average job"].map(number);
    freshPage();

    await open("/insights?month=2026-11");

    expect(running).toEqual([
      ["$19,065", "$16,260 by Nov 22"],
      ["87", "78 by Nov 22"],
      ["$219", "$208 by Nov 22"],
    ]);
    expect(["Charged", "Jobs done", "Average job"].map(number)).toEqual([
      ["$21,935", "$20,800 in October"],
      ["105", "98 in October"],
      ["$209", "$212 in October"],
    ]);
  });

  it("Given Canceled, then its line is the rate of this month and of the month before, both as sent", async () => {
    await open();
    const example = number("Canceled");
    // Rates that are not canceled / closed: the web must not work them out again.
    const before = decemberValue().before;
    answer({
      numbers: { ...numbers, cancelRateBasisPoints: 1200 },
      before: before && {
        ...before,
        numbers: { ...before.numbers, cancelRateBasisPoints: 3400 },
      },
    });

    await reload();

    expect(example).toEqual(["5", "5% of jobs, 7% by Nov 22"]);
    expect(number("Canceled")).toEqual(["5", "12% of jobs, 34% by Nov 22"]);
  });

  it("Given an answer whose numbers don't add up, then every number still shows as sent: the web works out none", async () => {
    answer({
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
        ...whereMoneyWent,
        months: whereMoneyWent.months.map((one) => ({
          ...one,
          chargedCents: 600600,
          keptCents: 700700,
          techPayCents: 800800,
          partsCents: 900900,
        })),
      },
      jobTypes: {
        ...jobTypes,
        rows: jobTypes.rows.map((row) => ({ ...row, keptPerJobCents: 110100 })),
      },
      payments: { ...payments, paidToTechsCents: 120100, paidToBusinessCents: 130100 },
      gotAway: {
        jobs: 9,
        quotedCents: 140100,
        jobsWithoutPrice: 0,
        byReason: [{ reason: "other", jobs: 1, quotedCents: 150100, jobsWithoutPrice: 0 }],
      },
    });

    await open();

    expect(texts(keptCard())).toContain("$2,002");
    expect(
      ["Charged", "Jobs done", "Average job", "Canceled"].map((one) => number(one)?.[0]),
    ).toEqual(["$1,001", "51", "$5,005", "52"]);
    const spoken = said(column("Nov"));
    for (const amount of ["$6,006", "$7,007", "$8,008", "$9,009"]) {
      expect(spoken).toContain(amount);
    }
    expect(read(topicRow("Job types", "Lockout"))).toContain("$1,101");
    expect(says(PAID)).toContain("$1,201");
    expect(read(topic(PAID))).toContain("$1,301");
    expect(read(topic(AWAY))).toMatch(/\b9 jobs\b/);
    expect(read(topic(AWAY))).toContain("$1,401");
    expect(read(topic(AWAY))).toContain("$1,501");
  });
});

describe("insights: the cards", () => {
  it('Given `most_kept_and_best_per_job` with 28 tenths, then Job types says the first type brings the most and the second keeps "2.8 times more per job"', async () => {
    await open();

    expect(says("Job types")).toContain("Lockout brings the most");
    expect(says("Job types")).toMatch(/Safe opening keeps you 2\.8 times more per job/);
  });

  it("Given job types, techs and areas, then the rows are in the API's order, and the best ones are marked in words too", async () => {
    await open();

    const order = (name: string, all: string[]) =>
      topicRows(name).flatMap((row) => all.filter((one) => texts(row).includes(one)));
    const types = ["Lockout", "Car key", "Smart lock install", "Rekey", "Safe opening"];
    const people = ["Dani", "Mike", "Carlos"];
    const places = ["Austin", "Cedar Park", "Round Rock"];
    expect(order("Job types", [...types].sort())).toEqual(types);
    expect(order("Your techs", [...people].sort())).toEqual(people);
    expect(order(AREAS, [...places].sort())).toEqual(places);
    const lockout = read(topicRow("Job types", "Lockout"));
    for (const value of ["34 jobs", "$3,320", "$98"]) expect(lockout).toContain(value);
    const dani = read(topicRow("Your techs", "Dani"));
    for (const value of ["$7,135", "32", "$223", "3", "$4,047"]) expect(dani).toContain(value);
    const austin = read(topicRow(AREAS, "Austin"));
    for (const value of ["40 jobs", "$123", "$4,932"]) expect(austin).toContain(value);
    const isBest = (name: string, row: string) => /\bbest\b/i.test(said(topicRow(name, row)));
    expect(types.map((one) => isBest("Job types", one))).toEqual([
      false,
      false,
      false,
      false,
      true,
    ]);
    expect(people.map((one) => isBest("Your techs", one))).toEqual([true, true, true]);
  });

  it("Given a tech with no best number, then their row says best nowhere", async () => {
    const rows = techRows.map((row, index) => (index === 1 ? { ...row, best: [] } : row));
    answer({ techs: { ...techs, rows } });

    await open();

    expect(topicRow("Your techs", "Mike")).toBeDefined();
    expect(said(topicRow("Your techs", "Mike"))).not.toMatch(/\bbest\b/i);
    expect(said(topicRow("Your techs", "Dani"))).toMatch(/\bbest\b/i);
  });

  const nothing = (title: { kind: "not_enough_jobs" | "no_jobs" }) => ({
    jobTypes: { ...jobTypes, title },
    techs: { ...techs, title },
    busyHours: { ...busyHours, title },
    areas: { ...areas, title },
    leadSources: { ...leadSources, title },
  });

  it("Given a title of `no_jobs`, then the card says so and names nobody; given `not_enough_jobs` or a null title, then only the topic shows", async () => {
    const cards = ["Job types", "Your techs", HOURS, AREAS, SOURCES];
    answer(nothing({ kind: "not_enough_jobs" }));
    await open();
    const few = cards.map(says);
    answer(nothing({ kind: "no_jobs" }));
    await reload();
    const none = cards.map(says);
    answer({ jobTypes: { ...jobTypes, title: null }, areas: { ...areas, title: null } });

    await reload();

    const anybody = /Lockout|Safe opening|Dani|Carlos|Friday|Austin|Google/;
    expect(few).toEqual(cards);
    none.forEach((one, index) => {
      expect(one, cards[index]).toMatch(/\bno\b.*\bjobs?\b/i);
      expect(one).not.toMatch(anybody);
    });
    expect([says("Job types"), says(AREAS)]).toEqual(["Job types", AREAS]);
    expect(topicRow("Job types", "Lockout")).toBeDefined();
  });

  it("Given `most_charged` with one tech for both, then the title names them once; given `one_tech`, then nobody is compared", async () => {
    await open();
    const two = says("Your techs");
    const most = { kind: "most_charged", techId: DANI, biggestAverageTechId: DANI } as const;
    // The rows agree with the title: nobody's average is above Dani's.
    const averageOfAll = techRows.map((row) => ({ ...row, averageCents: 15000 }));
    answer({ techs: { rows: averageOfAll, title: most } });
    await reload();
    const same = says("Your techs");
    const [dani] = techRows;
    if (!dani) throw new Error("no tech");
    answer({
      techs: { title: { kind: "one_tech", techId: DANI }, rows: [{ ...dani, best: [] }] },
    });

    await reload();

    expect(two).toMatch(/Dani.*Carlos/);
    expect(same.match(/Dani/g)).toHaveLength(1);
    expect(same).toMatch(/average/i);
    expect(topicRow("Your techs", "Dani")).toBeDefined();
    expect(says("Your techs")).not.toMatch(/\b(most|biggest|best|more)\b/i);
  });

  it("Given the owner taps a tech, then that tech's page opens, on the same month", async () => {
    await open("/insights?month=2026-11");

    await press(topicRow("Your techs", "Dani")?.querySelector("a, button"));

    expect(url()).toBe(`/insights/techs/${DANI}?month=2026-11`);
    expect(title()).toBe("One tech");
  });

  it("Given jobs closed with no tech, then that row shows and opens nothing", async () => {
    const noTech = {
      techId: null,
      name: null,
      ...numbersOf(10000, 6000, 0, 1, 0),
      best: [],
    };
    answer({ techs: { ...techs, rows: [...techRows, noTech] } });

    await open();

    const row = topicRows("Your techs").at(-1);
    expect(texts(row)).toContain("Unassigned");
    expect(read(row)).toContain("$60");
    expect(row?.querySelector("a, button")).toBeNull();
    expect(topicRow("Your techs", "Dani")?.querySelector("a, button")).not.toBeNull();
  });

  it("Given a removed tech, then the row reads as the web's words for a removed person", async () => {
    const rows = techRows.map((row, index) => (index === 0 ? { ...row, name: null } : row));
    answer({ techs: { ...techs, rows } });

    await open();

    expect(texts(topicRows("Your techs").at(techRows.length * -1))).toContain("Removed person");
    expect(says("Your techs")).toContain("Removed person");
    expect(shown()).not.toContain("null");
  });

  it('Given `busiest` Friday 16 to 20, then the title reads "Friday, 4 to 8 PM, is your busiest time" and the note "8 of December\'s 87 jobs came in those hours"', async () => {
    await open();

    expect(says(HOURS)).toBe("Friday, 4 to 8 PM, is your busiest time");
    expect(read(topic(HOURS))).toContain("8 of December's 87 jobs came in those hours");
  });

  it("Given `toHour` 24, then it reads 12 AM", async () => {
    const late = { kind: "busiest", weekday: 5, fromHour: 20, toHour: 24, jobs: 9 } as const;
    answer({ busyHours: { ...busyHours, title: { ...late, jobsInMonth: 3 } } });

    await open();

    expect(says(HOURS)).toBe("Friday, 8 PM to 12 AM, is your busiest time");
  });

  it("Given the grid, then the days go Monday to Sunday and the hours from 6 AM, and each block's jobs can be read", async () => {
    // Every block its own number, 101 to 184, so each can be found and put in order.
    const jobsIn = (weekday: number, hour: number) => 101 + weekday * 12 + hour / 2;
    answer({ busyHours: { ...busyHours, blocks: blocksOf(jobsIn) } });

    await open();

    const days = [1, 2, 3, 4, 5, 6, 0];
    const hours = [6, 8, 10, 12, 14, 16, 18, 20, 22, 0, 2, 4];
    const spoken = [...said(topic(HOURS)).matchAll(/\b1\d\d\b/g)].map(([one]) => Number(one));
    expect([...new Set(spoken)]).toEqual(
      days.flatMap((day) => hours.map((hour) => jobsIn(day, hour))),
    );
    const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "6 AM", "10 AM", "2 PM"];
    for (const label of labels) expect(holding(label, topic(HOURS)), label).toBeDefined();
  });

  it("Given What got away, then it shows the jobs, the quoted money and a row per reason; jobs with no price are named; given 0 jobs, a calm line", async () => {
    await open();
    const five = read(topic(AWAY));
    const reasons = topicRows(AWAY).map(read);
    answer({
      gotAway: {
        jobs: 5,
        quotedCents: 59500,
        jobsWithoutPrice: 2,
        byReason: [
          { reason: "found_someone_else", jobs: 3, quotedCents: 59500, jobsWithoutPrice: 0 },
          { reason: "customer_canceled", jobs: 2, quotedCents: 0, jobsWithoutPrice: 2 },
        ],
      },
    });
    await reload();
    const unpriced = read(topic(AWAY));
    answer({ gotAway: { jobs: 0, quotedCents: 0, jobsWithoutPrice: 0, byReason: [] } });

    await reload();

    expect(five).toMatch(/5 jobs.*\$1,125/);
    expect(reasons).toHaveLength(2);
    expect(reasons[0]).toMatch(/found someone else.*3 jobs.*\$595/i);
    expect(reasons[1]).toMatch(/customer canceled.*2 jobs.*\$530/i);
    expect(five).not.toMatch(/\b(no|without a) price/i);
    expect(unpriced).toMatch(/\b2\b.*\b(no|without a|had no) price/i);
    expect(topicRows(AWAY)).toHaveLength(0);
    expect(read(topic(AWAY))).toMatch(/\b(nothing|no)\b/i);
    expect(read(topic(AWAY))).not.toContain("$");
  });

  // B523, spec agent-os/specs/2026-12-23-1333-insights-got-away-jobs.
  const awayLinks = () =>
    linksIn(AWAY).map((one) => [words(one), one.getAttribute("href")] as const);

  it('Given 5 jobs got away in December 2026, when Insights shows, then the card has a link "See the 5 jobs" to `/jobs?month=2026-12&gotAway=true`', async () => {
    await open();
    const links = awayLinks();

    await press(linkNamed("See the 5 jobs"));

    expect(links).toEqual([["See the 5 jobs", "/jobs?month=2026-12&gotAway=true"]]);
    // Through the router, not a new page load.
    expect(url()).toBe("/jobs?month=2026-12&gotAway=true");
  });

  it('Given 1 job got away, when Insights shows, then the link reads "See the job"', async () => {
    const byReason = [
      { reason: "other" as const, jobs: 1, quotedCents: 9000, jobsWithoutPrice: 0 },
    ];
    answer({ gotAway: { jobs: 1, quotedCents: 9000, jobsWithoutPrice: 0, byReason } });

    await open();

    expect(awayLinks()).toEqual([["See the job", "/jobs?month=2026-12&gotAway=true"]]);
  });

  it("Given a past month is picked, when Insights shows, then the link holds that month", async () => {
    await open("/insights?month=2026-11");

    expect(awayLinks().map(([, href]) => href)).toEqual(["/jobs?month=2026-11&gotAway=true"]);
  });

  it("Given no job got away, when Insights shows, then the card has no link", async () => {
    await open();
    const some = awayLinks();
    answer({ gotAway: { jobs: 0, quotedCents: 0, jobsWithoutPrice: 0, byReason: [] } });

    await reload();

    expect(some).toHaveLength(1);
    expect(topic(AWAY)).toBeDefined();
    expect(awayLinks()).toEqual([]);
  });

  it('Given areas or lead sources with a null row, then it is last and reads "No area" or "Not set"', async () => {
    const noArea = {
      area: null,
      jobsDone: 60,
      chargedCents: 999900,
      keptCents: 888800,
      keptPerJobCents: 14813,
    };
    const notSet = { leadSource: null, jobsDone: 60, chargedCents: 777700 };
    answer({
      areas: { ...areas, rows: [...areas.rows, noArea] },
      leadSources: { ...leadSources, rows: [...leadSources.rows, notSet] },
    });

    await open();

    const last = [AREAS, SOURCES].map((name) => texts(topicRows(name).at(-1)));
    expect(last[0]).toContain("No area");
    expect(last[0]).toContain("$8,888");
    expect(last[1]).toContain("Not set");
    expect(last[1]).toContain("$7,777");
  });

  it("Given payments, then the title says what techs collected, the two parts show as sent, and Settle up opens `/money`", async () => {
    signIn({ [A]: [...OWNER, "balance.view_all"] });
    await open();
    const said = says(PAID);
    const parts = read(topic(PAID));
    const card = read(topicRow(PAID, "Card"));

    await press(linkNamed("Settle up"));

    expect(said).toBe("Techs collected $8,610 of it");
    expect(names(parts, "Paid to you", "$10,455")).toBe(true);
    expect(names(parts, "Paid to your techs", "$8,610")).toBe(true);
    expect(card).toContain("46");
    expect(card).toContain("$10,455");
    expect(url()).toBe("/money");
  });

  it("Given no `balance.view_all`, or Money shows another business, then there is no Settle up", async () => {
    await open();
    const without = [says(PAID), linkNamed("Settle up")];
    // Insights shows B, the first with `analytics.view_all`; Money shows A.
    signIn({ [A]: ["balance.view_all"], [B]: [...OWNER, "balance.view_all"] });
    freshPage();

    await open();

    expect(without).toEqual(["Techs collected $8,610 of it", undefined]);
    expect(sentTo("getOwnerInsights").at(-1)).toMatchObject({ businessId: B });
    expect(says(PAID)).toBe("Techs collected $8,610 of it");
    expect(linkNamed("Settle up")).toBeUndefined();
  });

  it("Given a month, job type, lead source or payment row, then it opens the same `/jobs` link as before; areas and hours are plain", async () => {
    answer({
      payments: {
        ...payments,
        rows: [...payments.rows, { method: null, jobsDone: 1, chargedCents: 100 }],
      },
    });
    await open();

    const links = (name: string) =>
      linksIn(name)
        .filter((one) => one.getAttribute("href")?.startsWith("/jobs"))
        .map((one) => [one.getAttribute("aria-label") ?? words(one), one.getAttribute("href")]);
    const at = "/jobs?month=2026-12";
    expect(links(WHERE).map(([, href]) => href)).toEqual(
      whereMoneyWent.months.map(({ month }) => `/jobs?month=${month}`),
    );
    expect(links(WHERE)[0]?.[0]).toBe("Open done jobs, July 2026");
    expect(links("Job types")).toHaveLength(jobTypes.rows.length);
    expect(links("Job types")[0]).toEqual([
      "Open Lockout jobs, December 2026",
      `${at}&jobType=${LOCKOUT}`,
    ]);
    expect(links(SOURCES)).toEqual([
      ["Open Google jobs, December 2026", `${at}&source=google`],
      ["Open Repeat jobs, December 2026", `${at}&source=repeat`],
      ["Open Referral jobs, December 2026", `${at}&source=referral`],
    ]);
    // "Not set" has no link.
    expect(links(PAID)).toEqual([
      ["Open Card jobs, December 2026", `${at}&payment=card`],
      ["Open Cash jobs, December 2026", `${at}&payment=cash`],
      ["Open Zelle jobs, December 2026", `${at}&payment=zelle`],
      ["Open Check jobs, December 2026", `${at}&payment=check`],
    ]);
    expect([linksIn(AREAS), linksIn(HOURS)]).toEqual([[], []]);
    // Through the router, not a new page load.
    await press(linkNamed("Open Google jobs, December 2026"));
    expect(url()).toBe(`${at}&source=google`);
  });
});

describe("insights: first jobs", () => {
  const first = (firstJobs: OwnerInsights["firstJobs"]) =>
    ok(finishedValue("2026-12", numbersOf(0, 0, 0, 0, 0), { firstJobs }));

  it("Given fewer than 10 jobs ever, then the page shows the jobs, and the charts to come only as silent outlines (B560)", async () => {
    api.answers.getOwnerInsights = () => first(threeJobs);

    await open();

    // The jobs are from all months, so an empty month shows them too.
    expect(shown()).toContain("Rekey");
    expect(shown()).not.toContain("Nothing collected in this period");
    const coming = ["Job types", "Your techs", HOURS];
    for (const name of TOPICS.filter((one) => !coming.includes(one))) {
      expect(topic(name), name).toBeUndefined();
    }
    for (const name of coming) {
      expect(topic(name)?.querySelector('[aria-hidden="true"]'), name).not.toBeNull();
      expect(topic(name)?.querySelector("table, a, li"), name).toBeNull();
      expect(said(topic(name)), name).not.toMatch(/\$|\d/);
    }
    expect(strip()).toBeUndefined();
  });

  it('Given 3 jobs, then it says kept so far, charged, each job with its type, tech and day, and "7 more jobs and this page can compare"', async () => {
    api.answers.getOwnerInsights = () => first(threeJobs);

    await open();

    expect(read(keptCard())).toMatch(/kept so far.*\$318/i);
    expect(shown()).toMatch(/\$575 charged|charged.*\$575/i);
    const rows = [...document.querySelectorAll("li")].map(read);
    const row = (type: string, tech: string) =>
      rows.find((one) => one.includes(type) && one.includes(tech));
    // 9 PM on Monday in the business's zone, Tuesday in UTC.
    expect(row("Rekey", "Dani")).toMatch(/Monday|Dec(ember)? 21/);
    expect(row("Rekey", "Dani")).toContain("$130");
    expect(row("Lockout", "Mike")).toMatch(/Sunday|Dec(ember)? 20/);
    expect(row("Lockout", "Mike")).toContain("$98");
    expect(row("Lockout", "Dani")).toMatch(/Saturday|Dec(ember)? 19/);
    expect(row("Lockout", "Dani")).toContain("$90");
    expect(shown()).toContain("7 more jobs and this page can compare");
  });

  it("Given fewer than 10 jobs ever, then the month picker, Compare months, Export and Technician payroll with its export stay, on the picked month", async () => {
    api.answers.getOwnerInsights = () => first(threeJobs);
    await open();

    expect(shownMonth()).toBe("December 2026");
    expect(linkNamed("Compare months")).toBeDefined();
    const jobs = [...document.querySelectorAll("li")].find((one) => read(one).includes("Rekey"));
    expect(isAbove(jobs, payroll())).toBe(true);
    await press(button("Export tech pay"));
    await press(button("Export to Excel"));

    expect(sentTo("exportTechPay")).toHaveLength(1);
    expect(sentTo("exportJobs")).toMatchObject([
      { from: "2026-12-01T06:00:00.000Z", to: "2027-01-01T06:00:00.000Z" },
    ]);
    await press(arrow("earlier"));
    expect(url()).toBe("/insights?month=2026-11");
    expect(sentTo("getTechPay").at(-1)).toMatchObject({ month: "2026-11" });
  });

  it("Given `mostKeptJobId` null, then no job is named the most", async () => {
    api.answers.getOwnerInsights = () => first(threeJobs);
    await open();
    const headings = () => [...document.querySelectorAll("h2")].map(words).join(" | ");
    const named = headings();
    api.answers.getOwnerInsights = () => first({ ...threeJobs, mostKeptJobId: null });

    await reload();

    expect(named).toMatch(/rekey kept you the most/i);
    expect(shown()).toContain("Rekey");
    expect(headings()).not.toMatch(/kept you the most/i);
  });

  it("Given no job yet, then the page keeps its cards: $0 kept, ten jobs to go, the cards to come (B560); New job opens the shell's drawer; without `job.create` there is no button", async () => {
    signIn({ [A]: [...OWNER, "job.create"] });
    api.answers.getOwnerInsights = () => first(noJobYet);
    await open();
    const empty = shown();
    await press(button("New job"));
    const opened = openDrawer.mock.calls.length;
    signIn({ [A]: OWNER });
    freshPage();

    await open();

    expect(empty).toMatch(/kept so far.*\$0/i);
    expect(empty).toContain("10 closed jobs and this page can compare");
    expect(empty).toContain("Which jobs bring the most");
    expect(document.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("0");
    expect(opened).toBe(1);
    expect(shown()).toContain("10 closed jobs and this page can compare");
    expect(button("New job")).toBeUndefined();
  });
});

describe("insights: month, states and layout", () => {
  it("Given the arrows, then earlier and later change the URL's month, and later is off on the current month", async () => {
    await open();
    const current = [isArrowOff(arrow("earlier")), isArrowOff(arrow("later"))];
    await press(arrow("earlier"));
    const november = [url(), shownMonth()];
    await press(arrow("earlier"));
    const october = url();
    await press(arrow("later"));

    expect(current).toEqual([false, true]);
    expect(november).toEqual(["/insights?month=2026-11", "November 2026"]);
    expect([october, url()]).toEqual(["/insights?month=2026-10", "/insights?month=2026-11"]);
  });

  it("Given the menu's last month, then the arrow to an earlier one is off", async () => {
    await open("/insights?month=2026-01");

    await press(menuButtons()[0]);

    expect(menuItems().map(words).at(-1)).toBe("January 2026");
    expect([isArrowOff(arrow("earlier")), isArrowOff(arrow("later"))]).toEqual([true, false]);
  });

  it("Given Compare months, then Compare opens with the shown month and the one before", async () => {
    await open("/insights?month=2026-11");

    await press(linkNamed("Compare months"));

    expect(url()).toBe("/insights/compare?month=2026-11&with=2026-10");
  });

  it("Given a slow answer for another month, then it never shows under the one picked", async () => {
    let landOctober: () => void = () => undefined;
    await open();
    api.answers.getOwnerInsights = (input) =>
      input.query?.month === "2026-10"
        ? new Promise((resolve) => {
            landOctober = () =>
              resolve(ok(finishedValue("2026-10", numbersOf(777700, 333300, 200000, 40, 1))));
          })
        : usual(input);
    await goTo("/insights?month=2026-10");
    const waiting = shown();
    await goTo("/insights?month=2026-11");

    landOctober();
    await reload();

    // December's numbers never show while October loads.
    expect(waiting).not.toContain("$19,065");
    expect(waiting).toContain("Adding up your numbers…");
    expect(shownMonth()).toBe("November 2026");
    expect(number("Charged")?.[0]).toBe("$21,935");
    expect(shown()).not.toContain("$7,777");
  });

  it("Given a chart, then each value can also be read as text, with a screen reader and without color", async () => {
    await open();

    const line = said(keptCard());
    const { month, booked, before } = decemberValue().keptByDay;
    for (const { day, keptCents } of [...month, ...booked, ...before]) {
      expect(line, `day ${day}`).toContain(dollars(keptCents));
    }
    for (const { chargedCents } of whereMoneyWent.months) {
      expect(said(topic(WHERE))).toContain(dollars(chargedCents));
    }
    const { months } = whereMoneyWent;
    const each = (value: (one: (typeof months)[number]) => string) => {
      const said = ["July", "August", "September", "October", "November", "December so far"];
      return months.map((one, index) => `${said[index]}: ${value(one)}`);
    };
    expect(numberMonths("Charged")).toEqual(each((one) => dollars(one.chargedCents)));
    expect(numberMonths("Jobs done")).toEqual(each((one) => String(one.jobsDone)));
    expect(numberMonths("Average job")).toEqual(each((one) => dollars(one.averageCents ?? 0)));
    expect(numberMonths("Canceled")).toEqual(each((one) => String(one.jobsCanceled)));
    for (const row of leadSources.rows) {
      expect(said(topic(SOURCES))).toContain(dollars(row.chargedCents));
    }
    for (const row of payments.rows) {
      expect(said(topic(PAID))).toContain(dollars(row.chargedCents));
    }
  });

  it("Given any insights screen, then no time on job and no pay per hour shows", async () => {
    await open();

    expect(TOPICS.map((name) => topic(name) !== undefined)).toEqual(TOPICS.map(() => true));
    expect(shown()).not.toMatch(/time on (the )?job|(per|an|a) hour|\/ ?h(ou)?r\b|minutes/i);
  });
});

describe("insights: permissions", () => {
  it("Given a 403 on a reload, then no held number shows", async () => {
    await open();
    const held = [number("Charged")?.[0], read(keptCard()).includes("$10,474")];
    api.answers.getOwnerInsights = () => failed("permission_denied");

    await reload();

    expect(held).toEqual(["$19,065", true]);
    for (const old of ["$19,065", "$10,474", "Lockout", "Austin", "Carlos"]) {
      expect(shown()).not.toContain(old);
    }
    expect(shown()).toContain("Reports couldn't load");
  });

  it("Given the business changes, then no number, tech or export banner of the first shows", async () => {
    await open("/insights?month=2026-11");
    await press(button("Export to Excel"));
    const before = [
      number("Charged")?.[0],
      topicRow("Your techs", "Carlos") !== undefined,
      banner("Downloaded 142 jobs") !== undefined,
    ];
    api.answers.getOwnerInsights = () => new Promise(() => undefined);

    await changeBusinesses({ [B]: OWNER });

    expect(before).toEqual(["$21,935", true, true]);
    expect(url()).toBe("/insights");
    expect(sentTo("getOwnerInsights").at(-1)).toEqual({ businessId: B });
    for (const old of ["$21,935", "Carlos", "Downloaded"]) expect(shown()).not.toContain(old);
  });
});
