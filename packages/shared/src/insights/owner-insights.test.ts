// Spec: agent-os/specs/2026-12-24-0143-phone-insights (B461), "Shared": the words and rules both apps need for Insights.
// Assumed door, through @jovi/shared:
//   insightTexts: the `insights.*` words both apps spread into their en.ts
//   ownerInsightWords({ t, money, personName, sourceName, methodName, reasonName }): each app's own translator, whole
//     dollars and names. Gives the web's functions of `owner.ts` by their names: keptCard(insights), numberItems,
//     moneyWent, jobTypesCard, techsCard, busyCard, gotAwayCard, areasCard, leadSourcesCard, paymentsCard, and
//     firstJobsCards(first, timeZone, now). No link and no app's own part in what they give
import { describe, expect, it } from "vitest";
import * as shared from "../index";
import { createTranslator, monthChoices, type OwnerInsights, ownerInsightsSchema } from "../index";

// A phone's Intl, as in apps/mobile/vitest.setup.ts: only this file's own copy changes.
const ON_PHONES = new Set(["DateTimeFormat", "NumberFormat", "Collator", "getCanonicalLocales"]);
for (const name of Object.getOwnPropertyNames(Intl)) {
  if (!ON_PHONES.has(name)) Reflect.deleteProperty(Intl, name);
}
Reflect.deleteProperty(Intl.NumberFormat.prototype, "formatToParts");

const id = (end: string) => `0193b6a0-7c00-7000-8000-0000000000${end}`;
const [DANI, CARLOS, LOCKOUT, SAFE] = [id("a3"), id("a4"), id("e2"), id("e5")];

const numbers = (chargedCents: number, keptCents: number, techPayCents: number) => ({
  chargedCents,
  keptCents,
  techPayCents,
  partsCents: chargedCents - keptCents - techPayCents,
  jobsDone: 10,
  jobsCanceled: 1,
  averageCents: Math.round(chargedCents / 10),
  cancelRateBasisPoints: 909,
});
const NOW = numbers(200000, 110000, 60000);
const type = (jobTypeId: string, name: string, keptCents: number, isBestPerJob: boolean) => ({
  jobTypeId,
  name,
  jobsDone: 5,
  keptCents,
  keptPerJobCents: keptCents / 5,
  isBestPerJob,
});

/** A small December 22, 2026; throws when it is not an answer the API could send. */
const answer = (parts: Partial<OwnerInsights> = {}): OwnerInsights =>
  ownerInsightsSchema.parse({
    timeZone: "America/Chicago",
    month: "2026-12",
    isRunning: true,
    throughDay: 22,
    tech: null,
    numbers: NOW,
    before: { month: "2026-11", throughDay: 22, numbers: numbers(180000, 90000, 60000) },
    expected: { keptCents: 130000, jobsAdded: 2, jobsWithoutPrice: 1 },
    keptByDay: {
      month: [
        { day: 1, keptCents: 0 },
        { day: 22, keptCents: 110000 },
      ],
      booked: [
        { day: 22, keptCents: 110000 },
        { day: 31, keptCents: 130000 },
      ],
      before: [{ day: 30, keptCents: 65000 }],
    },
    whereMoneyWent: {
      title: { kind: "kept_share", keptBasisPoints: 5500 },
      months: monthChoices("2026-12")
        .slice(0, 6)
        .reverse()
        .map((month) => ({ month, ...NOW })),
      bestMonth: "2026-12",
    },
    jobTypes: {
      title: {
        kind: "most_kept_and_best_per_job",
        mostKeptId: LOCKOUT,
        bestPerJobId: SAFE,
        timesTenths: 28,
      },
      mostDoneIds: [LOCKOUT],
      rows: [type(LOCKOUT, "Lockout", 60000, false), type(SAFE, "Safe opening", 50000, true)],
    },
    techs: {
      title: { kind: "one_tech", techId: DANI },
      rows: [{ techId: DANI, name: null, ...NOW, best: [] }],
    },
    nextToTechs: null,
    busyHours: {
      fromMonth: "2026-10",
      title: { kind: "busiest", weekday: 5, fromHour: 20, toHour: 24, jobs: 9, jobsInMonth: 3 },
      blocks: Array.from({ length: 84 }, (_, index) => ({
        weekday: Math.floor(index / 12),
        startHour: (index % 12) * 2,
        jobs: 0,
      })),
    },
    gotAway: {
      jobs: 1,
      quotedCents: 9000,
      jobsWithoutPrice: 0,
      byReason: [{ reason: "price_too_high", jobs: 1, quotedCents: 9000, jobsWithoutPrice: 0 }],
    },
    areas: {
      title: null,
      rows: [
        {
          area: null,
          jobsDone: 10,
          chargedCents: 200000,
          keptCents: 110000,
          keptPerJobCents: 11000,
        },
      ],
    },
    leadSources: {
      title: { kind: "most_jobs", leadSource: "google", jobs: 10 },
      rows: [{ leadSource: "google", jobsDone: 10, chargedCents: 200000 }],
    },
    payments: {
      paidToTechsCents: 80000,
      paidToBusinessCents: 120000,
      rows: [{ method: "cash", jobsDone: 10, chargedCents: 200000 }],
    },
    firstJobs: null,
    ...parts,
  });

const dollars = (cents: number) => `${cents < 0 ? "-" : ""}$${Math.abs(cents) / 100}`;
/** The words as an app makes them, with names that can be told from the shared ones. */
const wordsOf = () =>
  shared.ownerInsightWords({
    t: createTranslator({ locale: "en-US", texts: shared.insightTexts }),
    money: dollars,
    personName: (name: string | null) => name ?? "App's removed person",
    sourceName: (source: string) => `App's ${source}`,
    methodName: (method: string) => `App's ${method}`,
    reasonName: (reason: string) => `App's ${reason}`,
  });
/** Every text of a card, without the names of its fields. */
const text = (one: unknown): string => {
  if (typeof one === "string") return one;
  return one && typeof one === "object" ? Object.values(one).map(text).join("\n") : "";
};

describe("the shared words and rules of Insights", () => {
  it("Given `insightTexts` in `@jovi/shared`, then it has the `insights.*` words both apps say", () => {
    const texts: Record<string, unknown> = shared.insightTexts;

    expect(Object.keys(texts).every((key) => key.startsWith("insights."))).toBe(true);
    expect(texts).toMatchObject({
      "insights.keptThisMonth": "You kept this month",
      "insights.keepOfHundred": "You keep {amount} of every $100 you charge",
      "insights.gotAway": "What got away",
    });
  });

  it("Given `ownerInsightWords`, then a title is picked by its `kind`, with the app's own money and names", () => {
    const words = wordsOf();
    const insights = answer();

    expect(words.keptCard(insights)).toMatchObject({
      topic: "You kept this month",
      title: "$1100",
      line: expect.stringMatching(/^About \$1300 by December 31, with the 2 jobs already booked/),
    });
    expect(text(words.moneyWent(insights))).toContain("You keep $55 of every $100 you charge");
    expect(text(words.jobTypesCard(insights))).toMatch(/Safe opening keeps you 2\.8 times more/);
    expect(text(words.busyCard(insights))).toContain("Friday, 8 PM to 12 AM, is your busiest time");
    expect(text(words.techsCard(insights))).toContain("App's removed person");
    expect(text(words.leadSourcesCard(insights))).toContain("App's google");
    expect(text(words.paymentsCard(insights))).toContain("App's cash");
    expect(text(words.gotAwayCard(insights))).toContain("App's price_too_high");
    expect(text(words.areasCard(insights))).toMatch(/What you kept, by area.*No area/s);
  });

  // Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B1004)
  it("Given tax, then the kept money can be seen with it; not with no tax, for one tech, or when it is not known", () => {
    const otherOf = (own: Parameters<typeof answer>[0]) => wordsOf().keptCard(answer(own)).other;

    expect(otherOf({ keptWithTaxCents: 124_200, expectedWithTaxCents: 146_000 })).toEqual({
      label: "You kept this month, with tax",
      value: "$1242",
      see: "See it with tax",
      back: "See it without tax",
      // The expected amount has its tax too, or the month would end with less than it has.
      line: expect.stringMatching(/^About \$1460 by December 31/),
    });
    expect(otherOf({ keptWithTaxCents: 110_000 })).toBeUndefined();
    expect(otherOf({ keptWithTaxCents: null })).toBeUndefined();
  });

  it("Given a month of only imported jobs, then who took the money is Not known, and a type with no known money too (B856)", () => {
    const words = wordsOf();
    const { payments, jobTypes } = answer();
    const row = jobTypes.rows[0] as (typeof jobTypes.rows)[number];
    const insights = answer({
      payments: { ...payments, paidToTechsCents: 0, paidToBusinessCents: 0, rows: [] },
      jobTypes: {
        ...jobTypes,
        rows: [{ ...row, keptCents: 0, keptPerJobCents: 0, keptUnknownJobs: row.jobsDone }],
      },
    });

    expect(text(words.paymentsCard(insights).head)).toBe("How they paid\nNot known");
    expect(words.paymentsCard(insights).parts.map((part) => part.value)).toEqual(["—", "—"]);
    expect(words.jobTypesCard(insights).rows[0]).toMatchObject({
      value: "Not known",
      perJob: "Not known",
    });
  });

  it("Given a type and an area where some jobs' money is not known, then the row says how many, and a tech's own $0 stays $0 (B856)", () => {
    const words = wordsOf();
    const { jobTypes, areas, techs } = answer();
    const type = jobTypes.rows[0] as (typeof jobTypes.rows)[number];
    const area = areas.rows[0] as (typeof areas.rows)[number];
    const tech = techs?.rows[0] as NonNullable<typeof techs>["rows"][number];
    const insights = answer({
      keptUnknownJobs: 2,
      jobTypes: { ...jobTypes, rows: [{ ...type, jobsDone: 6, keptUnknownJobs: 2 }] },
      areas: { ...areas, rows: [{ ...area, jobsDone: 6, keptUnknownJobs: 2 }] },
      techs: techs && {
        ...techs,
        rows: [
          { ...tech, keptCents: 0 },
          { ...tech, techId: null, name: null, keptCents: 0 },
        ],
      },
    });

    expect(words.jobTypesCard(insights).rows[0]?.jobs).toBe("6 jobs, 2 not known");
    expect(words.areasCard(insights).rows[0]?.line).toMatch(/, 2 not known$/);
    const none = answer({
      areas: { ...areas, rows: [{ ...area, jobsDone: 6, keptCents: 0, keptUnknownJobs: 6 }] },
    });
    expect(words.areasCard(none).rows[0]).toMatchObject({ line: "6 jobs", value: "Not known" });
    expect(words.techsCard(insights)?.rows.map((one) => one.kept)).toEqual(["$0", "Not known"]);
  });

  it.each([
    [DANI, "Dani brought in the most"],
    [CARLOS, "Dani brought in the most"],
  ])(
    "Given a tech with too few jobs to be named and the biggest average in the table (named: %s), then the title says nothing of averages",
    (biggestAverageTechId, title) => {
      const words = wordsOf();
      const row = (techId: string, name: string, averageCents: number) => ({
        ...{ ...NOW, techId, name, averageCents },
        best: [],
      });
      const insights = answer({
        techs: {
          title: { kind: "most_charged", techId: DANI, biggestAverageTechId },
          rows: [row(DANI, "Dani", 10000), row(CARLOS, "Carlos", 12000), row(SAFE, "Ann", 31000)],
        },
      });

      expect(words.techsCard(insights)?.head).toMatchObject({ title });
    },
  );

  it("Given the owner did jobs too, then their row and the title speak of them as the owner, never as a tech (B964)", () => {
    const words = wordsOf();
    const row = (techId: string, name: string) => ({ ...NOW, techId, name, best: [] });
    const titled = (title: NonNullable<OwnerInsights["techs"]>["title"]) =>
      words.techsCard(
        answer({ techs: { title, rows: [row(DANI, "Dani"), row(CARLOS, "Carlos")] } }),
        DANI,
      );
    const most = (techId: string, biggestAverageTechId: string) =>
      titled({ kind: "most_charged", techId, biggestAverageTechId })?.head.title;

    expect(titled({ kind: "one_tech", techId: DANI })?.rows.map(({ name }) => name)).toEqual([
      "Owned by you",
      "Carlos",
    ]);
    expect(titled({ kind: "one_tech", techId: DANI })?.head.title).toBe(
      "You did all of these jobs yourself",
    );
    expect(most(DANI, CARLOS)).toBe("Your own jobs brought in the most");
    expect(most(CARLOS, DANI)).toBe("Carlos brought in the most");
  });

  it("Given imported jobs whose file doesn't say what was kept, then the page says so, and shows no share and no $0 (B856)", () => {
    const words = wordsOf();
    const some = answer({ keptUnknownJobs: 3 });
    const none = answer({
      keptUnknownJobs: 10,
      numbers: { ...some.numbers, keptCents: 0, techPayCents: 0, partsCents: 0 },
      whereMoneyWent: {
        ...some.whereMoneyWent,
        title: { kind: "nothing_kept" },
        months: some.whereMoneyWent.months.map((one) => ({
          ...one,
          keptCents: 0,
          techPayCents: 0,
          partsCents: 5000,
        })),
      },
    });

    expect(words.keptCard(some)).toMatchObject({
      title: "$1100",
      line: expect.stringMatching(
        /^Without 3 imported jobs: your file doesn't say what you kept\. About/,
      ),
    });
    expect(text(words.moneyWent(some).head)).toBe("Where the money went");
    expect(words.keptCard(none).title).toBe("Not known");
    expect(words.moneyWent(none).columns[0]?.tip.rows).toEqual([
      { label: "Charged", value: "$2000" },
      { label: "You kept", value: "Not known" },
      { label: expect.any(String), value: "Not known" },
      { label: "Parts", value: "$50" },
      { label: "Not known", value: "$1950" },
    ]);
  });

  it("Given a loss, then the kept line goes below 0, on one scale with the lines beside it", () => {
    const keptByDay = {
      month: [
        { day: 1, keptCents: 0 },
        { day: 22, keptCents: -20000 },
      ],
      booked: [],
      before: [{ day: 30, keptCents: 60000 }],
    };

    const { chart } = wordsOf().keptCard(answer({ keptByDay }));

    const sizes = chart.lines.map(({ id: line, points }) => [line, points.map(({ size }) => size)]);
    expect(sizes).toEqual([
      ["month", [0.25, 0]],
      ["before", [1]],
    ]);
  });

  it("Given what the shared rules give, then it has no link: each app adds its own", () => {
    const words = wordsOf();
    const insights = answer();

    const all = [
      words.jobTypesCard(insights),
      words.techsCard(insights),
      words.leadSourcesCard(insights),
      words.paymentsCard(insights),
      words.gotAwayCard(insights),
      words.moneyWent(insights),
    ];

    expect(JSON.stringify(all)).not.toMatch(/"href"|\/jobs\?|\/insights/);
  });

  it("Given the shared rules, then they run with only the `Intl` a phone has", () => {
    const words = wordsOf();
    const first = {
      jobsDone: 1,
      jobsToGo: 9,
      chargedCents: 20000,
      keptCents: 13000,
      mostKeptJobId: null,
      jobs: [
        {
          jobId: id("f1"),
          jobTypeName: "Rekey",
          techId: DANI,
          techName: "Dani",
          // 9 PM on Monday in Chicago: the 22nd in UTC.
          closedAt: "2026-12-22T03:00:00.000Z",
          keptCents: 13000,
        },
      ],
    };

    const cards = words.firstJobsCards(
      first,
      "America/Chicago",
      new Date("2026-12-22T18:00:00.000Z"),
    );

    expect("PluralRules" in Intl).toBe(false);
    expect(text(words.numberItems(answer()))).toMatch(/\$2000.*\$1800 by Nov 22/s);
    expect(text(cards)).toContain("Dani, Monday");
    expect(text(cards)).toContain("9 more jobs and this page can compare");
  });
});
