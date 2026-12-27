// Spec: agent-os/specs/2026-12-24-0730-web-customers-come-back (B465): the card "Customers who come
// back" on Insights, and its page. Markup as test/insights-page.fake.tsx: a card is a <section> whose
// first words are its topic and whose <h2> is what it says; its rows are <li>s or table rows.
import type { ReturningCustomers } from "@jovi/shared";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  B,
  banner,
  button,
  changeBusinesses,
  endPage,
  failed,
  freshPage,
  goBack,
  goOffline,
  goTo,
  heard,
  isAbove,
  keptCard,
  linkNamed,
  menuButtons,
  menuItem,
  names,
  never,
  OWNER,
  ok,
  openPage,
  press,
  read,
  reload,
  says,
  sentTo,
  settle,
  shown,
  shownMonth,
  signIn,
  startPage,
  stat,
  texts,
  title,
  topic,
  topicRows,
  url,
  words,
} from "../../../test/insights-page.fake";
import {
  CARLOS,
  DANI,
  decemberValue,
  finishedValue,
  MIKE,
  SMART_LOCK,
  threeJobs,
} from "../../../test/owner-insights.fake";
import {
  callAgainValue,
  customerNumbers,
  noJobs,
  quiet,
  returningValue,
  sixQuiet,
  techRow,
  typeRow,
} from "../../../test/returning-customers.fake";
import { LinkProvider } from "../ui";
import * as insights from ".";

vi.mock("../../api", async () => (await import("../../../test/insights-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/insights-page.fake")).fakeAuth);

const PAGE = "/insights/customers";
const CARD = "Customers who come back";
const SEE = "See who comes back";
const CALL = "To call again";
const BEST = "Your best customers";
const TYPES = "What brings people back";
const TECHS = "By tech on the first job";
const SHARE = "New and returning";
const RIGHTS = [...OWNER, "customer.view"];
const NO_CUSTOMERS = OWNER;

const open = (at: string) =>
  openPage(
    {
      month: insights.InsightsPage,
      history: insights.ArchivePage,
      compare: insights.ComparePage,
      tech: insights.TechPage,
      customers: (insights as unknown as Partial<Record<string, () => ReactNode>>)
        .ReturningCustomersPage,
      LinkProvider,
    },
    at,
  );
const monthIn = (input: Record<string, Record<string, unknown>>) =>
  typeof input.query?.month === "string" ? input.query.month : "2026-12";
const answer = (parts: Partial<ReturningCustomers>) => {
  api.answers.getReturningCustomers = (input) => ok(returningValue(monthIn(input), parts));
};
const answerQuiet = (...value: Parameters<typeof callAgainValue>) => {
  api.answers.listCallAgain = () => ok(callAgainValue(...value));
};
const rateWith = (parts: Partial<ReturningCustomers["comeBackRate"]>) =>
  answer({ comeBackRate: { ...returningValue().comeBackRate, ...parts } });

const rowsOf = (name: string) => topicRows(name).map((row) => texts(row));
const see = () => linkNamed(SEE) ?? button(SEE);
const boxes = () => document.querySelectorAll("[data-skeleton]").length;
const calls = () => [...document.querySelectorAll<HTMLAnchorElement>('a[href^="tel:"]')];
const FIRST_THREE = [
  ["Oak Hill Realty", "4 jobs, last in August"],
  ["Nina Alvarez", "2 jobs, last in July"],
  ["Lakeside Dental", "3 jobs, last in August"],
];
/** A person's row without its Call. */
const people = (name: string) => rowsOf(name).map((row) => row.slice(0, 2));
const many = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    quiet(index + 1, `Customer ${index + 1}`, 2, "2026-08-20T18:00:00.000Z"),
  );

beforeEach(() => {
  startPage();
  vi.setSystemTime(new Date("2026-12-22T18:00:00Z"));
  signIn({ [A]: RIGHTS });
  api.answers.getOwnerInsights = (input) =>
    ok(monthIn(input) === "2026-12" ? decemberValue() : finishedValue(monthIn(input)));
  answer({});
});
afterEach(endPage);

describe("insights: customers who come back card", () => {
  it('Given 20 of 87 done jobs from past customers, then the card says "20 of 87 jobs came from past customers"', async () => {
    await open("/insights");

    expect(says(CARD)).toBe("20 of 87 jobs came from past customers");
  });

  it('Given 6 customers to call again, then the card names the first 3 in the API\'s order, each with "4 jobs, last in August"', async () => {
    await open("/insights");

    expect(rowsOf(CARD)).toEqual(FIRST_THREE);
  });

  it('Given the owner presses "See who comes back", then the page opens on the month Insights shows', async () => {
    await open("/insights");
    await press(see());
    const current = url();
    freshPage();
    await open("/insights?month=2026-11");

    await press(see());

    expect(current).toBe(`${PAGE}?month=2026-12`);
    expect(url()).toBe(`${PAGE}?month=2026-11`);
  });

  it("Given nobody to call again, then the card has its title and button and no rows", async () => {
    answer({ callAgain: 0 });
    answerQuiet([]);

    await open("/insights");

    expect(says(CARD)).toBe("20 of 87 jobs came from past customers");
    expect(see()).toBeDefined();
    expect(rowsOf(CARD)).toEqual([]);
  });

  it('Given a month with no done job, then the card says "No jobs done to compare"', async () => {
    const value = decemberValue();
    api.answers.getOwnerInsights = () =>
      ok({ ...value, numbers: { ...value.numbers, jobsDone: 0, jobsCanceled: 0 } });
    answer({
      numbers: { cameBack: noJobs, new: noJobs },
      newAndReturning: { ...returningValue().newAndReturning, title: { kind: "no_jobs" } },
    });

    await open("/insights");

    expect(shown()).toContain("No collected revenue in this period");
    expect(says(CARD)).toBe("No jobs done to compare");
  });

  it('Given an earlier month, then the title is that month\'s and the names are under "To call again today"', async () => {
    await open("/insights?month=2026-11");

    const said = texts(topic(CARD));

    expect(says(CARD)).toBe("24 of 105 jobs came from past customers");
    expect(said).toContain("To call again today");
    expect(said.indexOf("To call again today")).toBeLessThan(said.indexOf("Oak Hill Realty"));
    expect(rowsOf(CARD)).toEqual(FIRST_THREE);
    expect(sentTo("listCallAgain")).toEqual([{ businessId: A }]);
  });

  it("Given fewer than 10 jobs ever, or one tech's page, then the card doesn't show and nothing is asked for it", async () => {
    const asked = () => sentTo("getReturningCustomers").length + sentTo("listCallAgain").length;
    await open("/insights");
    const control = [asked(), topic(CARD) !== undefined];
    freshPage();
    api.sent.length = 0;
    api.answers.getOwnerInsights = () => ok(decemberValue({ firstJobs: threeJobs }));
    await open("/insights");
    const few = [asked(), topic(CARD)];
    freshPage();
    api.sent.length = 0;
    api.answers.getOwnerInsights = () =>
      ok({
        ...finishedValue("2026-11"),
        tech: { techId: DANI, name: "Dani", techPercent: 35 },
        techs: null,
      });

    await open(`/insights/techs/${DANI}?month=2026-11`);

    expect(control).toEqual([2, true]);
    expect(few).toEqual([0, undefined]);
    expect([asked(), topic(CARD)]).toEqual([0, undefined]);
  });

  it("Given its reads are not back yet, then one gray box is in its place and the rest of Insights shows", async () => {
    api.answers.getReturningCustomers = never;
    api.answers.listCallAgain = never;

    await open("/insights");

    expect(boxes()).toBe(1);
    expect(says("Unpaid")).toBe("$1,240 is waiting, $420 for over a month");
    expect(shown()).toContain("Where the money went");
  });

  it('Given either read fails, then the card says "Customers who come back couldn\'t load" with Try again, which asks again what failed, and the rest of Insights stays', async () => {
    const reads = ["getReturningCustomers", "listCallAgain"] as const;
    for (const id of reads) {
      const other = reads.find((one) => one !== id) as string;
      freshPage();
      api.sent.length = 0;
      const good = api.answers[id] ?? (() => ok(callAgainValue()));
      api.answers[id] = () => failed("internal");
      await open("/insights");
      const failedPage = shown();
      const before = [sentTo(id).length, sentTo(other).length];
      api.answers[id] = good;

      await press(button("Try again"));

      expect(failedPage, id).toContain("Customers who come back couldn't load");
      expect(failedPage, id).toContain("Where the money went");
      expect(failedPage, id).toContain("$1,240 is waiting");
      expect(before, id).toEqual([1, 1]);
      expect([sentTo(id).length, sentTo(other).length], id).toEqual([2, 1]);
      expect(says(CARD), id).toBe("20 of 87 jobs came from past customers");
      expect(rowsOf(CARD), id).toEqual(FIRST_THREE);
    }
  });
});

describe("customers who come back: numbers", () => {
  it("Given the page, then the first card is what was kept from past customers, and only it is tinted", async () => {
    await open(PAGE);

    const tinted = [...document.querySelectorAll("section")].filter((one) =>
      one.classList.contains("bg-chart-card-tint"),
    );

    expect(title()).toBe(CARD);
    expect(texts(keptCard()).slice(0, 2)).toEqual(["Kept from past customers", "$2,393"]);
    expect(tinted).toEqual([keptCard()]);
  });

  it('Given a running month with 2 priced booked jobs and 1 without a price, then the line says "20 of 87 jobs, and 3 more booked by December 31"', async () => {
    await open(PAGE);

    expect(texts(keptCard())).toContain("20 of 87 jobs, and 3 more booked by December 31");
  });

  it('Given a finished month, or no booked job, then the line says only "20 of 87 jobs"', async () => {
    const { keptByDay } = returningValue();
    answer({
      isRunning: false,
      throughDay: 31,
      expected: null,
      keptByDay: { ...keptByDay, booked: [] },
    });
    await open(PAGE);
    const finished = texts(keptCard());
    freshPage();
    answer({ expected: { keptCents: 239_300, jobsAdded: 0, jobsWithoutPrice: 0 } });

    await open(PAGE);

    expect(finished).toContain("20 of 87 jobs");
    expect(texts(keptCard())).toContain("20 of 87 jobs");
    expect(shown()).not.toContain("more booked");
  });

  it("Given kept money below 0, then it shows with a minus", async () => {
    const { numbers } = returningValue();
    answer({ numbers: { ...numbers, cameBack: customerNumbers(20, 424_000, -12_000) } });

    await open(PAGE);

    expect(says("Kept from past customers")).toBe("−$120");
  });

  it('Given 2299 basis points and `same`, then the title says "23 of every 100 jobs are from past customers, same as November"; `more` and `fewer` say "more than" and "fewer than"; null says no month', async () => {
    const { newAndReturning } = returningValue();
    const said: string[] = [];
    for (const against of ["same", "more", "fewer", null] as const) {
      freshPage();
      answer({
        newAndReturning: {
          ...newAndReturning,
          title: { kind: "share", shareBasisPoints: 2299, against },
        },
      });
      await open(PAGE);
      said.push(says(SHARE));
    }

    expect(said).toEqual([
      "23 of every 100 jobs are from past customers, same as November",
      "23 of every 100 jobs are from past customers, more than November",
      "23 of every 100 jobs are from past customers, fewer than November",
      "23 of every 100 jobs are from past customers",
    ]);
  });

  it("Given six months, then each has a column with its came back and new jobs, and an empty month has none", async () => {
    const { newAndReturning } = returningValue();
    const months = newAndReturning.months.map((one, index) =>
      index === 2 ? { ...one, cameBack: 0, new: 0 } : one,
    );
    answer({ newAndReturning: { ...newAndReturning, months } });
    await open(PAGE);

    const columns = topicRows(SHARE);
    const parts = columns.map((one) => one.querySelectorAll('[style*="height"]').length);

    expect(
      columns.map((one) =>
        ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].find((name) => words(one).includes(name)),
      ),
    ).toEqual(["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
    expect(parts).toEqual([2, 2, 0, 2, 2, 2]);
    expect(words(columns[0] as Element)).toMatch(/20.*62|62.*20/);
    expect(words(columns[5] as Element)).toMatch(/20.*67|67.*20/);
  });

  it('Given December 22, then "Jobs from past customers" has "17 by Nov 22" under it; given a finished month, "17 in October"; with no month before, no line', async () => {
    const label = "Jobs from past customers";
    await open(PAGE);
    const current = stat(label);
    freshPage();
    await open(`${PAGE}?month=2026-11`);
    const finished = stat(label);
    freshPage();
    answer({ before: null, keptByDay: { ...returningValue().keptByDay, before: [] } });

    await open(PAGE);

    expect(current).toEqual(["20", "17 by Nov 22"]);
    expect(finished).toEqual(["24", "17 in October"]);
    expect(stat(label)).toEqual(["20"]);
  });

  it('Given averages of $212 and $221, then "Their average job" says $212 and "$221 for new customers"; with no job from past customers, "—"', async () => {
    await open(PAGE);
    const both = stat("Their average job");
    freshPage();
    answer({ numbers: { ...returningValue().numbers, cameBack: noJobs } });

    await open(PAGE);

    expect(both).toEqual(["$212", "$221 for new customers"]);
    expect(stat("Their average job")?.[0]).toBe("—");
  });

  it('Given 43 of 193 first jobs, then "Came back in 2 months" says 22% and "43 of 193 first jobs"; with no first job, "—" and no line', async () => {
    await open(PAGE);
    const some = stat("Came back in 2 months");
    freshPage();
    rateWith({
      firstJobs: 0,
      cameBack: 0,
      rateBasisPoints: null,
      jobTypes: { title: { kind: "no_jobs" }, rows: [] },
      techs: { title: { kind: "no_jobs" }, rows: [] },
    });

    await open(PAGE);

    expect(some).toEqual(["22%", "43 of 193 first jobs"]);
    expect(stat("Came back in 2 months")).toEqual(["—"]);
  });

  it('Given 6 to call again, then the number says 6 and "quiet for 3 months"', async () => {
    await open(PAGE);

    expect(stat(CALL)).toEqual(["6", "quiet for 3 months"]);
  });
});

describe("customers who come back: who and what", () => {
  it("Given best customers, then up to 5 rows have name, jobs, last job's month and charged, in the API's order, and the title says \"Hill Country Rentals used you 9 times\"", async () => {
    await open(PAGE);

    expect(says(BEST)).toBe("Hill Country Rentals used you 9 times");
    expect(rowsOf(BEST)).toEqual([
      ["Hill Country Rentals", "9", "December", "$2,140"],
      ["Oak Hill Realty", "4", "August", "$960"],
      ["Marta Silva", "4", "December", "$815"],
      ["Lakeside Dental", "3", "August", "$745"],
      ["Ben Carter", "3", "November", "$610"],
    ]);
  });

  it('Given the top customer has 2 jobs, then the title says "Not enough jobs to compare yet" and the rows stay', async () => {
    const rows = (returningValue().bestCustomers?.rows ?? [])
      .slice(0, 2)
      .map((row) => ({ ...row, jobsDone: 2 }));
    answer({ bestCustomers: { title: { kind: "not_enough_jobs" }, rows } });

    await open(PAGE);

    expect(says(BEST)).toBe("Not enough jobs to compare yet");
    expect(rowsOf(BEST).map((row) => row.slice(0, 2))).toEqual([
      ["Hill Country Rentals", "2"],
      ["Oak Hill Realty", "2"],
    ]);
  });

  it('Given job types, then the title says "After Smart lock install, 35 of 100 customers come back" and each row has "7 of 20", 35% and a bar', async () => {
    await open(PAGE);

    const bars = topicRows(TYPES).map((row) => row.querySelectorAll('[style*="width"]').length);

    expect(says(TYPES)).toBe("After Smart lock install, 35 of 100 customers come back");
    expect(rowsOf(TYPES)).toEqual([
      ["Smart lock install", "7 of 20", "35%"],
      ["Rekey", "15 of 48", "31%"],
      ["Car key", "8 of 42", "19%"],
      ["Lockout", "11 of 69", "16%"],
      ["Safe opening", "2 of 14", "14%"],
    ]);
    expect(bars).toEqual([1, 1, 1, 1, 1]);
  });

  it('Given techs, then the title says "Customers come back most after Carlos", an erased one is "Removed person" and jobs with no tech are "Unassigned"', async () => {
    rateWith({
      techs: {
        title: { kind: "comes_back_most", techId: CARLOS },
        rows: [
          techRow(CARLOS, "Carlos", 14, 48),
          techRow(MIKE, null, 18, 82),
          techRow(null, null, 11, 63),
        ],
      },
    });

    await open(PAGE);

    expect(says(TECHS)).toBe("Customers come back most after Carlos");
    expect(rowsOf(TECHS)).toEqual([
      ["Carlos", "14 of 48", "29%"],
      ["Removed person", "18 of 82", "22%"],
      ["Unassigned", "11 of 63", "17%"],
    ]);
  });

  it('Given one tech did every first job, then the title says "Carlos is the only tech with jobs done"', async () => {
    rateWith({
      techs: {
        title: { kind: "one_tech", techId: CARLOS },
        rows: [techRow(CARLOS, "Carlos", 43, 193)],
      },
    });

    await open(PAGE);

    expect(says(TECHS)).toBe("Carlos is the only tech with jobs done");
  });

  it("Given nobody came back, then those two cards have their rows and no title that names a best one", async () => {
    rateWith({
      firstJobs: 20,
      cameBack: 0,
      rateBasisPoints: 0,
      jobTypes: { title: null, rows: [typeRow(SMART_LOCK, "Smart lock install", 0, 20)] },
      techs: {
        title: null,
        rows: [techRow(CARLOS, "Carlos", 0, 12), techRow(DANI, "Dani", 0, 8)],
      },
    });

    await open(PAGE);

    // With nothing to say the topic is the heading.
    expect(says(TYPES)).toBe(TYPES);
    expect(says(TECHS)).toBe(TECHS);
    expect(rowsOf(TYPES)).toEqual([["Smart lock install", "0 of 20", "0%"]]);
    expect(rowsOf(TECHS)).toEqual([
      ["Carlos", "0 of 12", "0%"],
      ["Dani", "0 of 8", "0%"],
    ]);
  });

  it('Given December, then the note says "First jobs from July to September, and who came back within 2 months."', async () => {
    await open(PAGE);

    expect(texts(topic(TECHS))).toContain(
      "First jobs from July to September, and who came back within 2 months.",
    );
  });

  it("Given any chart, then each value can also be read as text, with a screen reader and without color", async () => {
    await open(PAGE);

    const kept = heard(keptCard()).join(" ");
    const months = topicRows(SHARE).map((one) => heard(one).join(" "));
    const types = heard(topic(TYPES)).join(" ");
    const techs = heard(topic(TECHS)).join(" ");

    // The last amount of this month's line and of the booked one.
    expect(kept).toContain("$2,393");
    expect(kept).toContain("$2,630");
    const counts = returningValue().newAndReturning.months;
    expect(months).toHaveLength(counts.length);
    for (const [index, one] of counts.entries()) {
      const said = months[index] ?? "";
      expect(names(said, "Came back", String(one.cameBack)), said).toBe(true);
      expect(names(said, "New", String(one.new)), said).toBe(true);
    }
    expect(types).toContain("Smart lock install 7 of 20 35%");
    expect(techs).toContain("Carlos 14 of 48 29%");
  });

  it("Given the page, then no time on job and no pay per hour shows", async () => {
    await open(PAGE);

    expect(shown()).toContain("Kept from past customers");
    expect(shown()).not.toMatch(/time on (the )?job|per hour|\bhours?\b/i);
  });
});

describe("customers who come back: call again", () => {
  it("Given Call on a customer to call again, then it is a `tel:` link with their number, read aloud with their name", async () => {
    await open(PAGE);

    const first = calls()[0];

    expect(first?.getAttribute("href")).toBe(`tel:${sixQuiet[0]?.phone}`);
    expect(words(first ?? document.createElement("a"))).toContain("Call");
    expect(heard(first).join(" ")).toMatch(/Call.*Oak Hill Realty/);
  });

  it('Given 6 to call again, then the card says "6 good customers went quiet" with 5 rows and "See all 6"; pressing it shows all 6 in the card', async () => {
    await open(PAGE);
    const said = says(CALL);
    const five = people(CALL);
    const at = url();

    await press(button("See all 6"));

    expect(said).toBe("6 good customers went quiet");
    expect(five).toEqual([
      ...FIRST_THREE,
      ["Tom Becker", "2 jobs, last in August"],
      ["Maple Street Cafe", "2 jobs, last in July"],
    ]);
    expect(people(CALL)).toEqual([...five, ["Ray Dunn", "2 jobs, last in June"]]);
    // "See all" is gone, so the focus goes to the first customer it brought.
    expect(document.activeElement).toBe(calls()[5]);
    expect(url()).toBe(at);
  });

  it('Given 5 or fewer, then all show and there is no "See all"; given 1, then "1 good customer went quiet"', async () => {
    answer({ callAgain: 5 });
    answerQuiet(sixQuiet.slice(0, 5));
    await open(PAGE);
    const five = [says(CALL), people(CALL).length, shown().includes("See all")];
    freshPage();
    answer({ callAgain: 1 });
    answerQuiet(sixQuiet.slice(0, 1));

    await open(PAGE);

    expect(five).toEqual(["5 good customers went quiet", 5, false]);
    expect([says(CALL), people(CALL).length, shown().includes("See all")]).toEqual([
      "1 good customer went quiet",
      1,
      false,
    ]);
  });

  it('Given 130, then the title says 130 and "See the first 100" shows 100 rows', async () => {
    answer({ callAgain: 130 });
    answerQuiet(many(100), 130);
    await open(PAGE);

    await press(button("See the first 100"));

    expect(says(CALL)).toBe("130 good customers went quiet");
    expect(people(CALL)).toHaveLength(100);
  });

  it('Given nobody, then the card says "No good customers went quiet" with no rows', async () => {
    answer({ callAgain: 0 });
    answerQuiet([]);

    await open(PAGE);

    expect(says(CALL)).toBe("No good customers went quiet");
    expect(rowsOf(CALL)).toEqual([]);
  });

  it("Given a last job in an earlier year, more than 12 months ago, then the row says its year too", async () => {
    answerQuiet([quiet(1, "Oak Hill Realty", 4, "2025-08-20T18:00:00.000Z")]);
    await open(PAGE);
    const old = people(CALL);
    freshPage();
    // An earlier year, but within the last 12 months: no year.
    vi.setSystemTime(new Date("2027-01-10T18:00:00Z"));
    answerQuiet([quiet(1, "Oak Hill Realty", 4, "2026-08-20T18:00:00.000Z")]);

    await open(PAGE);

    expect(old).toEqual([["Oak Hill Realty", "4 jobs, last in August 2025"]]);
    expect(people(CALL)).toEqual([["Oak Hill Realty", "4 jobs, last in August"]]);
  });

  it("Given a last job in the same month a year ago, then the row says its year, and a month later it doesn't", async () => {
    answerQuiet([
      // Exactly 12 months ago, then the next month's first evening in the business time zone.
      quiet(1, "Oak Hill Realty", 4, "2025-12-22T18:00:00.000Z"),
      quiet(2, "Nina Alvarez", 2, "2026-01-02T01:00:00.000Z"),
    ]);

    await open(PAGE);

    expect(people(CALL)).toEqual([
      ["Oak Hill Realty", "4 jobs, last in December 2025"],
      ["Nina Alvarez", "2 jobs, last in January"],
    ]);
  });

  it('Given a customer saved without a name, then the row says "No name" and Call still works', async () => {
    answerQuiet([quiet(9, null, 2, "2026-08-20T18:00:00.000Z")]);

    await open(PAGE);

    expect(people(CALL)).toEqual([["No name", "2 jobs, last in August"]]);
    expect(calls().map((one) => one.getAttribute("href"))).toEqual(["tel:+15125550009"]);
  });

  it("Given a last job at 11 PM on August 31 in the business time zone, then the row says August", async () => {
    answerQuiet([quiet(1, "Oak Hill Realty", 4, "2026-09-01T04:00:00.000Z")]);

    await open(PAGE);

    expect(people(CALL)).toEqual([["Oak Hill Realty", "4 jobs, last in August"]]);
  });

  it('Given an earlier month, then the list is still today\'s and the card and its number say "To call again today"', async () => {
    await open(`${PAGE}?month=2026-11`);

    expect(says("To call again today")).toBe("6 good customers went quiet");
    expect(people("To call again today").slice(0, 3)).toEqual(FIRST_THREE);
    expect(stat("To call again today")?.[0]).toBe("6");
    expect(topic(CALL)).toBeUndefined();
    expect(sentTo("listCallAgain")).toEqual([{ businessId: A }]);
  });
});

describe("customers who come back: month and business", () => {
  it("Given a month is picked, then the page, its URL and the way back to Insights are on that month", async () => {
    await open(PAGE);

    await press(menuButtons()[0]);
    await press(menuItem("November 2026"));

    expect(url()).toBe(`${PAGE}?month=2026-11`);
    expect(shownMonth()).toBe("November 2026");
    expect(stat("Jobs from past customers")?.[0]).toBe("24");
    expect(linkNamed("Insights")?.getAttribute("href")).toBe("/insights?month=2026-11");
  });

  it("Given another business is picked, then the first one's numbers, names and month never show under it", async () => {
    await open(`${PAGE}?month=2026-11`);
    const before = shown();
    api.sent.length = 0;
    api.answers.getReturningCustomers = never;
    api.answers.listCallAgain = never;
    api.answers.getOwnerInsights = never;

    await changeBusinesses({ [B]: RIGHTS });

    expect(before).toContain("$2,700");
    expect(before).toContain("Oak Hill Realty");
    expect(before).toContain("November 2026");
    expect(shown()).not.toMatch(/\$2,700|Oak Hill Realty|Hill Country Rentals|November/);
    expect(url()).not.toContain("2026-11");
    expect(api.sent.length).toBeGreaterThan(0);
    for (const { input } of api.sent) expect(input.query).toEqual({ businessId: B });
  });

  it("Given a wrong month in the URL, then the current month shows", async () => {
    for (const month of ["soon", "2026-13"]) {
      freshPage();
      api.sent.length = 0;

      await open(`${PAGE}?month=${month}`);

      expect(shownMonth(), month).toBe("December 2026");
      expect(says("Kept from past customers"), month).toBe("$2,393");
      expect(JSON.stringify(api.sent), month).not.toContain(month);
    }
  });
});

describe("customers who come back: a month to come", () => {
  it("Given a month to come in the URL, which the API refuses, then the current month shows, as for a wrong one", async () => {
    const refuse = (input: Record<string, Record<string, unknown>>) =>
      monthIn(input) > "2026-12" ? failed("validation_failed") : ok(returningValue());
    api.answers.getReturningCustomers = refuse;
    await open(`${PAGE}?month=2027-01`);
    const back = linkNamed("Insights")?.getAttribute("href");
    const both = [shownMonth(), says("Kept from past customers")];
    freshPage();
    // The refusal is back before the current month.
    api.answers.getReturningCustomers = (input) =>
      input.query?.month === undefined ? never() : refuse(input);

    await open(`${PAGE}?month=2027-01`);

    expect(both).toEqual(["December 2026", "$2,393"]);
    expect(back).toBe("/insights?month=2026-12");
    expect(shown()).not.toContain("couldn't load");
    expect(boxes()).toBeGreaterThan(0);
  });
});

describe("customers who come back: permissions", () => {
  it('Given a person without `customer.view`, then the call again list is not asked, the card on Insights has no names, and the page has no "To call again" or "Your best customers" card, but all other cards', async () => {
    signIn({ [A]: NO_CUSTOMERS });
    answer({ bestCustomers: null });
    await open("/insights");
    const onInsights = [says(CARD), rowsOf(CARD), see() !== undefined];
    freshPage();

    await open(PAGE);

    expect(onInsights).toEqual(["20 of 87 jobs came from past customers", [], true]);
    expect([topic(CALL), topic(BEST)]).toEqual([undefined, undefined]);
    for (const name of ["Kept from past customers", SHARE, TYPES, TECHS]) {
      expect(topic(name), name).toBeDefined();
    }
    expect(stat(CALL)?.[0]).toBe("6");
    expect(sentTo("listCallAgain")).toEqual([]);
  });

  it('Given a person without `analytics.view_all`, then the page says "No access to insights", with no month menu, and asks nothing', async () => {
    signIn({ [A]: ["job.view_all", "customer.view"] });

    await open(PAGE);

    expect(shown()).toContain("No access to insights");
    expect(menuButtons()).toEqual([]);
    expect(api.sent).toEqual([]);
  });

  it("Given `customer.view` in one business and `analytics.view_all` in another, then the list is not asked for either", async () => {
    signIn({ [A]: ["job.view_all", "customer.view"], [B]: ["analytics.view_all"] });
    answer({ bestCustomers: null });
    await open("/insights");
    const onInsights = says(CARD);
    freshPage();

    await open(PAGE);

    expect(onInsights).toBe("20 of 87 jobs came from past customers");
    expect(says("Kept from past customers")).toBe("$2,393");
    expect(sentTo("getReturningCustomers").at(-1)).toMatchObject({ businessId: B });
    expect(sentTo("listCallAgain")).toEqual([]);
  });

  it.each(["permission_denied", "not_found", "no_business"])(
    "Given the card's read answers 403, 404 or no business after its names showed, then those names leave the screen (%s)",
    async (code) => {
      answerQuiet();
      await open("/insights");
      const card = shown();
      api.answers.listCallAgain = () => failed(code);

      await reload();

      expect(card).toContain("Nina Alvarez");
      expect(shown()).not.toContain("Nina Alvarez");
    },
  );

  it.each(["permission_denied", "not_found", "no_business"])(
    "Given a read of the page answers 403, 404 or no business after its names showed, then those names leave the screen (%s)",
    async (code) => {
      answerQuiet();
      await open(PAGE);
      const page = shown();
      api.answers.listCallAgain = () => failed(code);
      await reload();
      const listGone = shown();
      api.answers.getReturningCustomers = () => failed(code);

      await reload();

      expect(page).toContain("Nina Alvarez");
      // Only the list was refused: the best customers are the other read's.
      expect(listGone).not.toContain("Nina Alvarez");
      expect(listGone).toContain("Hill Country Rentals");
      expect(shown()).not.toContain("Hill Country Rentals");
    },
  );

  it.each(
    ["permission_denied", "not_found", "no_business"].flatMap((code) =>
      ["/insights", PAGE].map((at): [string, string] => [code, at]),
    ),
  )(
    "Given the refusal is followed by a 500, then the names and phones stay away (%s, %s)",
    async (code, at) => {
      answerQuiet();
      await open(at);
      const held = shown();
      api.answers.listCallAgain = () => failed(code);
      api.answers.getReturningCustomers = () => failed(code);
      await reload();
      api.answers.listCallAgain = () => failed("internal");
      api.answers.getReturningCustomers = () => failed("internal");

      await reload();

      expect(held).toContain("Nina Alvarez");
      expect(shown()).not.toMatch(/Nina Alvarez|Hill Country Rentals/);
      expect(calls()).toEqual([]);
    },
  );

  it("Given one month is refused, then another month seen before does not show its held names", async () => {
    await open(`${PAGE}?month=2026-11`);
    await goTo(`${PAGE}?month=2026-10`);
    const before = shown();
    api.answers.getReturningCustomers = () => failed("permission_denied");
    await reload();
    api.answers.getReturningCustomers = () => failed("internal");

    await goTo(`${PAGE}?month=2026-11`);

    expect(before).toContain("Hill Country Rentals");
    expect(shown()).not.toContain("Hill Country Rentals");
    expect(shown()).toContain("Reports couldn't load");
  });

  it("Given the current month is refused and the shown month fails in the same reload, then the shown month's names and numbers leave, and it is asked again once", async () => {
    const pages = [
      { at: PAGE, id: "getReturningCustomers", held: "Hill Country Rentals" },
      { at: "/insights", id: "getOwnerInsights", held: "Where the money went" },
    ];
    for (const code of ["permission_denied", "no_business"]) {
      for (const { at, id, held } of pages) {
        freshPage();
        api.answers = {};
        await open(`${at}?month=2026-11`);
        const before = shown();
        const asked = sentTo(id).length;
        api.answers[id] = (input) => failed(input.query?.month === undefined ? code : "internal");

        await reload();

        expect(before, `${code} ${at}`).toContain(held);
        expect(shown(), `${code} ${at}`).not.toContain(held);
        expect(shown(), `${code} ${at}`).toContain("Reports couldn't load");
        // The current month once; the shown one in the reload, and once more for the refusal.
        expect(sentTo(id).length - asked, `${code} ${at}`).toBe(3);
      }
    }
  });

  it("Given Insights is refused after this page was seen, then back here a 500 does not show its held names", async () => {
    await open(PAGE);
    const before = shown();
    api.answers.getOwnerInsights = () => failed("permission_denied");
    api.answers.getReturningCustomers = () => failed("internal");
    await goTo("/insights");

    await goTo(PAGE);

    expect(before).toContain("Hill Country Rentals");
    expect(shown()).not.toContain("Hill Country Rentals");
    expect(shown()).toContain("Reports couldn't load");
  });
});

describe("customers who come back: one refusal drops the rest", () => {
  it("Given the call again list is refused, then the best customers' held names leave too, also when their read then fails", async () => {
    for (const code of ["permission_denied", "not_found", "no_business"]) {
      freshPage();
      answer({});
      answerQuiet();
      await open(PAGE);
      const before = shown();
      api.answers.listCallAgain = () => failed(code);
      api.answers.getReturningCustomers = () => failed("internal");

      await reload();

      expect(before, code).toContain("Hill Country Rentals");
      expect(shown(), code).not.toContain("Hill Country Rentals");
      expect(shown(), code).toContain("Reports couldn't load");
    }
  });

  it("Given a read that needs `analytics.view_all` is refused, then the call again list's held names and phones don't come back", async () => {
    for (const code of ["permission_denied", "not_found", "no_business"]) {
      freshPage();
      answer({});
      answerQuiet();
      await open(PAGE);
      const before = [shown().includes("Nina Alvarez"), calls().length > 0];
      api.answers.getReturningCustomers = () => failed(code);
      api.answers.listCallAgain = () => failed("internal");
      await reload();
      answer({});

      await reload();

      expect(before, code).toEqual([true, true]);
      expect(says("Kept from past customers"), code).toBe("$2,393");
      expect(shown(), code).not.toContain("Nina Alvarez");
      expect(calls(), code).toEqual([]);
    }
  });

  it("Given some cards stay refused, then Insights is asked again and shows, and nothing is asked in a loop", async () => {
    const refused = ["listCallAgain", "getMoneyToActOn", "getTechPay"];
    const asks = ["getOwnerInsights", ...refused];
    // Slow, as a real one: the cards that wait for the month go away and come back.
    api.answers.getOwnerInsights = () =>
      new Promise((done) => {
        setTimeout(() => done(ok(decemberValue())), 12);
      });
    const comeBackToTab = async () => {
      window.dispatchEvent(new Event("visibilitychange"));
      for (let i = 0; i < 4; i += 1) await settle();
      return asks.map((id) => sentTo(id).length);
    };
    await open("/insights");
    const names = shown().includes("Nina Alvarez");
    for (const id of refused) api.answers[id] = () => failed("permission_denied");

    const first = await comeBackToTab();
    for (let i = 0; i < 4; i += 1) await settle();
    const later = asks.map((id) => sentTo(id).length);
    const second = await comeBackToTab();

    expect(names).toBe(true);
    expect(later).toEqual(first);
    // Each refused card once. The month: with the tab, and again for the refusals that found it held.
    expect(second.slice(1).map((count, index) => count - (first[index + 1] ?? 0))).toEqual([
      1, 1, 1,
    ]);
    expect((second[0] ?? 0) - (first[0] ?? 0)).toBeLessThanOrEqual(3);
    expect(topic("Where the money went")).toBeDefined();
    expect(shown()).not.toContain("Nina Alvarez");
  });

  it("Given the refused list may be seen again, then Try again and coming back to the page ask for it", async () => {
    api.answers.listCallAgain = () => failed("permission_denied");
    await open(PAGE);
    const refused = shown().includes("Nina Alvarez");
    answerQuiet();
    await press(button("Try again"));
    const pressed = shown().includes("Nina Alvarez");
    api.answers.listCallAgain = () => failed("permission_denied");
    await reload();
    await goTo("/insights/history");
    answerQuiet();

    await goTo(PAGE);

    expect([refused, pressed]).toEqual([false, true]);
    expect(shown()).toContain("Nina Alvarez");
  });
});

describe("customers who come back: states", () => {
  it("Given the page loads, then its header shows over the gray boxes", async () => {
    api.answers.getReturningCustomers = never;
    api.answers.listCallAgain = never;

    await open(PAGE);

    const heading = document.querySelector("h1") ?? undefined;
    expect(title()).toBe(CARD);
    expect(boxes()).toBeGreaterThan(0);
    expect(isAbove(heading, document.querySelector("[data-skeleton]") ?? undefined)).toBe(true);
  });

  it("Given the page's read fails, then the error shows with Try again", async () => {
    api.answers.getReturningCustomers = () => failed("internal");
    await open(PAGE);
    const failedPage = [title(), banner("Reports couldn't load") !== undefined];
    answer({});

    await press(button("Try again"));

    expect(failedPage).toEqual([CARD, true]);
    expect(says("Kept from past customers")).toBe("$2,393");
  });

  it('Given only the call again list fails, then its card says "Customers to call again couldn\'t load" with Try again, and the rest stays', async () => {
    api.answers.listCallAgain = () => failed("internal");
    await open(PAGE);
    const failedPage = shown();
    const best = says(BEST);
    answerQuiet();

    await press(button("Try again"));

    expect(failedPage).toContain("Customers to call again couldn't load");
    expect(best).toBe("Hill Country Rentals used you 9 times");
    expect(says(CALL)).toBe("6 good customers went quiet");
  });

  it("Given only the call again list fails on a reload, then its names stay under the banner, and Try again asks for it", async () => {
    await open(PAGE);
    api.answers.listCallAgain = () => failed("internal");
    await reload();
    const stale = banner("Couldn't refresh");
    const isOver = isAbove(stale, keptCard());
    const held = people(CALL).slice(0, 3);
    answerQuiet();

    await press(button("Try again"));

    expect(stale).toBeDefined();
    expect(isOver).toBe(true);
    expect(held).toEqual(FIRST_THREE);
    expect(banner("Couldn't refresh")).toBeUndefined();
    expect(people(CALL).slice(0, 3)).toEqual(FIRST_THREE);
  });

  it("Given a reload fails, or the browser is offline, then the numbers stay under a banner", async () => {
    await open(PAGE);
    api.answers.getReturningCustomers = () => failed("internal");
    await reload();
    const stale = banner("Couldn't refresh");
    const afterReload = [stale !== undefined, isAbove(stale, keptCard()), read(keptCard())];
    freshPage();
    answer({});
    await open(PAGE);

    await goOffline();

    const offline = banner("You're offline");
    expect(afterReload.slice(0, 2)).toEqual([true, true]);
    expect(afterReload[2]).toContain("$2,393");
    expect(isAbove(offline, keptCard())).toBe(true);
    expect(says("Kept from past customers")).toBe("$2,393");
  });

  it("Given a month with no done job, then the page shows $0, its cards say so in words, and the call again list is still there", async () => {
    const value = returningValue();
    answer({
      numbers: { cameBack: noJobs, new: noJobs },
      expected: { keptCents: 0, jobsAdded: 0, jobsWithoutPrice: 0 },
      newAndReturning: { ...value.newAndReturning, title: { kind: "no_jobs" } },
      comeBackRate: {
        ...value.comeBackRate,
        firstJobs: 0,
        cameBack: 0,
        rateBasisPoints: null,
        jobTypes: { title: { kind: "no_jobs" }, rows: [] },
        techs: { title: { kind: "no_jobs" }, rows: [] },
      },
      bestCustomers: { title: { kind: "no_jobs" }, rows: [] },
    });

    await open(PAGE);

    expect(says("Kept from past customers")).toBe("$0");
    for (const name of [SHARE, TYPES, TECHS, BEST]) {
      expect(says(name), name).toBe("No jobs done to compare");
    }
    expect(says(CALL)).toBe("6 good customers went quiet");
    expect(people(CALL).slice(0, 3)).toEqual(FIRST_THREE);
  });

  it("Given fewer than 10 jobs ever, then the page's address goes to Insights with its first jobs, and Back does not return here", async () => {
    answer({ hasCharts: false });
    api.answers.getOwnerInsights = () => ok(decemberValue({ firstJobs: threeJobs }));
    await open("/money");

    await goTo(PAGE);
    const landed = url();
    const page = shown();
    await goBack();

    expect(landed).toMatch(/^\/insights(\?month=2026-12)?$/);
    expect(page).toContain("Your first jobs");
    expect(url()).toBe("/money");
  });
});
