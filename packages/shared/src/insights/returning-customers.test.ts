// Spec: agent-os/specs/2026-12-26-1610-phone-customers-back (B465): the rules both apps share for customers who come
// back. What each app shows is in its own tests. Assumed door, through @jovi/shared:
//   returningCustomerWords({ t, money, personName, customerName }): each app's own translator, whole dollars and names;
//     `customerName(null)` is a customer saved without a name. It gives, by the web's names where it had one:
//   lastJobMonth(at, timeZone, now), customerRow(customer, timeZone, now) { id, name, line, call { href, name } },
//   cameFromPast(returning), keptFromPastCard(returning) { topic, title, line, chart }, shareTitle(returning),
//   comeBackTypesCard(returning) and comeBackTechsCard(returning) { head, top, rows }, bestCustomersTitle(returning),
//   callAgainHead(callAgain, isEarlier) { topic, title }, seeAll(callAgain)
import { describe, expect, it } from "vitest";
import * as shared from "../index";
import {
  type CallAgain,
  callAgainSchema,
  createTranslator,
  monthChoices,
  type ReturningCustomers,
  returningCustomersSchema,
} from "../index";

// A phone's Intl, as in apps/mobile/vitest.setup.ts: only this file's own copy changes.
const ON_PHONES = new Set(["DateTimeFormat", "NumberFormat", "Collator", "getCanonicalLocales"]);
for (const name of Object.getOwnPropertyNames(Intl)) {
  if (!ON_PHONES.has(name)) Reflect.deleteProperty(Intl, name);
}
Reflect.deleteProperty(Intl.NumberFormat.prototype, "formatToParts");

type Card = { head: unknown; top: string | null; rows: { label: string; size: number }[] };
interface Words {
  lastJobMonth(at: string, timeZone: string, now: Date): string;
  customerRow(one: CallAgain["customers"][number], timeZone: string, now: Date): unknown;
  cameFromPast(returning: ReturningCustomers): string;
  keptFromPastCard(returning: ReturningCustomers): {
    topic: string;
    title: string;
    line: string;
    chart: { lines: { id: string; points: { size: number }[] }[] };
  };
  shareTitle(returning: ReturningCustomers): string;
  comeBackTypesCard(returning: ReturningCustomers): Card;
  comeBackTechsCard(returning: ReturningCustomers): Card;
  bestCustomersTitle(returning: ReturningCustomers): string | null;
  callAgainHead(callAgain: CallAgain, isEarlier: boolean): unknown;
  seeAll(callAgain: CallAgain): string;
}
const { returningCustomerWords, insightTexts } = shared as unknown as {
  returningCustomerWords?: (tools: unknown) => Words;
  insightTexts: typeof shared.insightTexts;
};

/** The words as an app makes them, with names that can be told from the shared ones. */
function wordsOf(): Words {
  if (!returningCustomerWords) throw new Error("no returningCustomerWords in @jovi/shared yet");
  return returningCustomerWords({
    t: createTranslator({ locale: "en-US", texts: insightTexts }),
    money: (cents: number) => `${cents < 0 ? "-" : ""}$${Math.abs(cents) / 100}`,
    personName: (name: string | null) => name ?? "App's removed person",
    customerName: (name: string | null) => name ?? "App's no name",
  });
}

const CHICAGO = "America/Chicago";
const NOW = new Date("2026-12-22T18:00:00.000Z");
const id = (end: string) => `0193b6a0-7c00-7000-8000-0000000000${end}`;
const [CARLOS, MIKE, LOCK, REKEY, HILL] = [id("a6"), id("a5"), id("e4"), id("e1"), id("c1")];
const count = (jobsDone: number, keptCents: number) => ({
  jobsDone,
  chargedCents: keptCents * 2,
  keptCents,
  averageCents: jobsDone ? Math.round((keptCents * 2) / jobsDone) : null,
});
const rate = (firstJobs: number, cameBack: number) => ({
  firstJobs,
  cameBack,
  rateBasisPoints: Math.round((cameBack * 10_000) / firstJobs),
});

/** A small December 22, 2026; throws when it is not an answer the API could send. */
const answer = (parts: Partial<ReturningCustomers> = {}): ReturningCustomers =>
  returningCustomersSchema.parse({
    timeZone: CHICAGO,
    month: "2026-12",
    isRunning: true,
    throughDay: 22,
    hasCharts: true,
    numbers: { cameBack: count(20, 239_300), new: count(67, 808_100) },
    before: {
      month: "2026-11",
      throughDay: 22,
      cameBack: count(17, 200_000),
      new: count(61, 710_000),
    },
    expected: { keptCents: 263_000, jobsAdded: 2, jobsWithoutPrice: 1 },
    keptByDay: {
      month: [
        { day: 1, keptCents: 0 },
        { day: 22, keptCents: 239_300 },
      ],
      booked: [],
      before: [{ day: 30, keptCents: 270_000 }],
    },
    newAndReturning: {
      title: { kind: "share", shareBasisPoints: 2299, against: "same" },
      months: monthChoices("2026-12")
        .slice(0, 6)
        .reverse()
        .map((month) => ({ month, cameBack: 20, new: 67 })),
    },
    comeBackRate: {
      fromMonth: "2026-07",
      toMonth: "2026-09",
      ...rate(68, 22),
      jobTypes: {
        title: { kind: "comes_back_most", jobTypeId: LOCK, rateBasisPoints: 3500 },
        rows: [
          { jobTypeId: LOCK, name: "Smart lock install", ...rate(20, 7) },
          { jobTypeId: REKEY, name: "Rekey", ...rate(48, 15) },
        ],
      },
      techs: {
        title: { kind: "comes_back_most", techId: CARLOS },
        rows: [
          { techId: CARLOS, name: "Carlos", ...rate(20, 7) },
          { techId: MIKE, name: null, ...rate(24, 8) },
          { techId: null, name: null, ...rate(24, 7) },
        ],
      },
    },
    callAgain: 6,
    bestCustomers: {
      title: { kind: "used_most", customerId: HILL, jobsDone: 9 },
      rows: [
        {
          customerId: HILL,
          name: null,
          jobsDone: 9,
          chargedCents: 214_000,
          lastJobAt: "2026-12-18T18:00:00.000Z",
        },
      ],
    },
    ...parts,
  });

const quiet = (name: string | null, lastJobAt: string): CallAgain["customers"][number] => ({
  customerId: HILL,
  name,
  phone: "+15125550001",
  jobsDone: 4,
  lastJobAt,
});
const list = (total: number, listed = Math.min(total, 100)): CallAgain =>
  callAgainSchema.parse({
    timeZone: CHICAGO,
    total,
    customers: Array.from({ length: listed }, () => quiet("Oak Hill", "2026-08-20T18:00:00.000Z")),
  });
/** Every text of a card, without the names of its fields. */
const text = (one: unknown): string => {
  if (typeof one === "string") return one;
  return one && typeof one === "object" ? Object.values(one).map(text).join("\n") : "";
};

describe("the shared words and rules of customers who come back", () => {
  it("Given a last job, then its month is in the business time zone, with its year from the same month a year ago on", () => {
    const { lastJobMonth } = wordsOf();

    const months = [
      "2026-12-18T18:00:00.000Z",
      // 11 PM on August 31 in Chicago.
      "2026-09-01T04:00:00.000Z",
      "2026-01-02T18:00:00.000Z",
      "2025-12-22T18:00:00.000Z",
      "2025-08-20T18:00:00.000Z",
    ].map((at) => lastJobMonth(at, CHICAGO, NOW));

    expect(months).toEqual(["December", "August", "January", "December 2025", "August 2025"]);
  });

  it("Given a customer to call again, then the row has their name, their jobs with the last one's month, and Call with their number", () => {
    const { customerRow } = wordsOf();

    const named = customerRow(quiet("Oak Hill", "2026-08-20T18:00:00.000Z"), CHICAGO, NOW);
    const noName = customerRow(quiet(null, "2026-08-20T18:00:00.000Z"), CHICAGO, NOW);

    expect(named).toEqual({
      id: HILL,
      name: "Oak Hill",
      line: "4 jobs, last in August",
      call: { href: "tel:+15125550001", name: "Call Oak Hill" },
    });
    expect(noName).toMatchObject({ name: "App's no name", call: { name: "Call App's no name" } });
  });

  it("Given a month, then its jobs from past customers are worded for the row and for the page, with the booked ones", () => {
    const words = wordsOf();
    const none = { cameBack: count(0, 0), new: count(0, 0) };

    const rows = [answer(), answer({ numbers: none })].map((one) => words.cameFromPast(one));
    const pages = [answer(), answer({ expected: null, isRunning: false })].map(
      (one) => words.keptFromPastCard(one).line,
    );

    expect(rows).toEqual(["20 of 87 jobs came from past customers", "No jobs done to compare"]);
    expect(pages).toEqual(["20 of 87 jobs, and 3 more booked by December 31", "20 of 87 jobs"]);
  });

  it("Given the money kept from past customers, then the card has the app's own money and one line per month on one scale", () => {
    const card = wordsOf().keptFromPastCard(answer());

    expect(card).toMatchObject({ topic: "Kept from past customers", title: "$2393" });
    expect(card.chart.lines.map(({ id: line, points }) => [line, points.at(-1)?.size])).toEqual([
      ["month", 239_300 / 270_000],
      ["before", 1],
    ]);
  });

  // Spec: agent-os/specs/2026-12-27-0930-import-past-jobs (B856)
  it("Given imported jobs whose file doesn't say what was kept, then the card says so and never shows $0", () => {
    const { numbers } = answer();
    const cardOf = (cameBack: Partial<typeof numbers.cameBack>) =>
      wordsOf().keptFromPastCard(
        answer({
          expected: null,
          numbers: { ...numbers, cameBack: { ...numbers.cameBack, ...cameBack } },
        }),
      );

    expect(cardOf({ keptUnknownJobs: 1 })).toMatchObject({
      title: "$2393",
      line: "20 of 87 jobs. Without 1 imported job: your file doesn't say what you kept.",
    });
    expect(cardOf({ keptUnknownJobs: 20, keptCents: 0 }).title).toBe("Not known");
  });

  it("Given the share's title, then it names the month before by `against`, and none for null or no month before", () => {
    const { shareTitle } = wordsOf();
    const { newAndReturning } = answer();
    const titled = (title: ReturningCustomers["newAndReturning"]["title"], parts = {}) =>
      shareTitle(answer({ newAndReturning: { ...newAndReturning, title }, ...parts }));
    const share = { kind: "share" as const, shareBasisPoints: 2299 };

    const said = [
      titled({ ...share, against: "same" }),
      titled({ ...share, against: "more" }),
      titled({ ...share, against: "fewer" }),
      titled({ ...share, against: null }),
      titled({ ...share, against: "same" }, { before: null }),
      titled({ kind: "no_jobs" }),
      titled({ kind: "not_enough_jobs" }),
    ];

    const base = "23 of every 100 jobs are from past customers";
    expect(said).toEqual([
      `${base}, same as November`,
      `${base}, more than November`,
      `${base}, fewer than November`,
      base,
      base,
      "No jobs done to compare",
      "Not enough jobs to compare yet",
    ]);
  });

  it("Given job types and techs of the first jobs, then each row has its count, percent and size, and the title names the best", () => {
    const words = wordsOf();

    const types = words.comeBackTypesCard(answer());
    const techs = words.comeBackTechsCard(answer());

    expect(text(types.head)).toContain("After Smart lock install, 35 of 100 customers come back");
    expect(types.top).toBe(LOCK);
    expect(text(types.rows)).toMatch(/Smart lock install.*7 of 20.*35%/s);
    expect(types.rows.map(({ size }) => size)).toEqual([1, 3125 / 3500]);
    expect(text(techs.head)).toContain("Customers come back most after Carlos");
    expect(techs.top).toBe(CARLOS);
    expect(techs.rows.map(({ label }) => label)).toEqual([
      "Carlos",
      "App's removed person",
      "Unassigned",
    ]);
  });

  it("Given no best type or tech, then nothing is named: one tech is the only one, and null has the topic as its title", () => {
    const words = wordsOf();
    const { comeBackRate } = answer();
    const techs = (title: ReturningCustomers["comeBackRate"]["techs"]["title"]) =>
      words.comeBackTechsCard(
        answer({ comeBackRate: { ...comeBackRate, techs: { ...comeBackRate.techs, title } } }),
      );
    const types = words.comeBackTypesCard(
      answer({
        comeBackRate: { ...comeBackRate, jobTypes: { ...comeBackRate.jobTypes, title: null } },
      }),
    );

    const one = techs({ kind: "one_tech", techId: CARLOS });

    expect(text(one.head)).toContain("Carlos is the only tech with jobs done");
    expect(one.top).toBeNull();
    expect(techs(null).head).toEqual({ title: "By tech on the first job" });
    expect(types.head).toEqual({ title: "What brings people back" });
    expect(types.top).toBeNull();
  });

  it("Given best customers, then the title says how often the top one used you; null when they may not be seen", () => {
    const { bestCustomersTitle } = wordsOf();
    const rows = answer().bestCustomers?.rows ?? [];

    const said = [
      answer(),
      answer({ bestCustomers: { title: { kind: "not_enough_jobs" }, rows } }),
      answer({ bestCustomers: null }),
    ].map((one) => bestCustomersTitle(one));

    expect(said).toEqual([
      "App's no name used you 9 times",
      "Not enough jobs to compare yet",
      null,
    ]);
  });

  it("Given customers to call again, then the head counts all of them, and the way to the rest says how many it has", () => {
    const { callAgainHead, seeAll } = wordsOf();

    const heads = [callAgainHead(list(6), false), callAgainHead(list(1), true)];
    const nobody = callAgainHead(list(0), false);

    expect(heads).toEqual([
      { topic: "To call again", title: "6 good customers went quiet" },
      { topic: "To call again today", title: "1 good customer went quiet" },
    ]);
    expect(nobody).toEqual({ topic: "To call again", title: "No good customers went quiet" });
    expect([seeAll(list(6)), seeAll(list(130))]).toEqual(["See all 6", "See the first 100"]);
  });

  it("Given what the shared rules give, then it has no link of an app, and runs with only the `Intl` a phone has", () => {
    const words = wordsOf();

    const all = [
      words.keptFromPastCard(answer()),
      words.comeBackTypesCard(answer()),
      words.comeBackTechsCard(answer()),
    ];

    expect("PluralRules" in Intl).toBe(false);
    expect(JSON.stringify(all)).not.toMatch(/"href"|\/insights/);
  });
});
