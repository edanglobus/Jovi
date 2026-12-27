// Spec: agent-os/specs/2026-12-24-0530-insights-to-act-on (B463): the Unpaid and Estimates cards.
// "Follow up on 2": agent-os/specs/2026-12-25-1830-web-estimate-waiting (B594).
// Markup as test/insights-page.fake.tsx: a card is a <section> whose first words are its topic and
// whose <h2> is what it says. The squares are hidden from screen readers, one element each.
import type { MoneyToActOn } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  B,
  button,
  changeBusinesses,
  endPage,
  failed,
  freshPage,
  heard,
  linkNamed,
  never,
  OWNER,
  ok,
  openPage,
  press,
  read,
  says,
  sentTo,
  shown,
  signIn,
  startPage,
  texts,
  topic,
  topicRows,
  url,
} from "../../../test/insights-page.fake";
import {
  DANI,
  decemberValue,
  finishedValue,
  moneyValue,
  threeJobs,
} from "../../../test/owner-insights.fake";
import { LinkProvider, NewJobOpener } from "../ui";
import * as insights from ".";

vi.mock("../../api", async () => (await import("../../../test/insights-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/insights-page.fake")).fakeAuth);

const open = (at = "/insights") =>
  openPage(
    {
      month: insights.InsightsPage,
      history: insights.ArchivePage,
      compare: insights.ComparePage,
      tech: insights.TechPage,
      shell: (page) => <NewJobOpener value={vi.fn()}>{page}</NewJobOpener>,
      LinkProvider,
    },
    at,
  );
const answer = (parts: Partial<MoneyToActOn>) => {
  api.answers.getMoneyToActOn = () => ok(moneyValue(parts));
};

type Unpaid = MoneyToActOn["unpaid"];
type Estimates = MoneyToActOn["estimates"];
const unpaidOf = (week: number, older = 0): Unpaid => {
  const total = week + older;
  return {
    title: total
      ? { kind: "waiting", totalCents: total, olderCents: older }
      : { kind: "nothing_unpaid" },
    invoices: Number(week > 0) + Number(older > 0),
    totalCents: total,
    ages: (["week", "month", "older"] as const).map((age) => {
      const cents = { week, month: 0, older }[age];
      return { age, invoices: Number(cents > 0), totalCents: cents };
    }),
  };
};
const estimatesOf = (approved: number, waiting: number, declined: number): Estimates => {
  const counted = approved + waiting + declined;
  return {
    title: counted
      ? { kind: "became_jobs", becameJobs: approved, counted }
      : { kind: "no_estimates" },
    results: (["became_job", "waiting", "declined"] as const).map((result, index) => ({
      result,
      estimates: [approved, waiting, declined][index] ?? 0,
      totalCents: 0,
    })),
  };
};

const unpaidCard = () => topic("Unpaid");
const estimateCard = () => topic("Estimates");
const rowsOf = (name: string) => topicRows(name).map((row) => texts(row));
const controls = (card: Element | undefined) => [...(card?.querySelectorAll("a, button") ?? [])];
/** Drawn things with no words: bar parts and squares. */
const drawn = (card: Element | undefined) =>
  [...(card?.querySelectorAll('[aria-hidden="true"] *') ?? [])].filter(
    (one) => one.children.length === 0,
  );
const SEE = "See unpaid jobs";
const followUp = () => linkNamed("Follow up on 2") ?? button("Follow up on 2");

beforeEach(() => {
  startPage();
  vi.setSystemTime(new Date("2026-12-22T18:00:00Z"));
  signIn({ [A]: [...OWNER, "job.close"] });
});
afterEach(endPage);

describe("insights: unpaid card", () => {
  it('Given $1,240 unpaid with $420 over 30 days, then the card says "$1,240 is waiting, $420 for over a month" and has a row per age with its count and money', async () => {
    await open();

    expect(says("Unpaid")).toBe("$1,240 is waiting, $420 for over a month");
    expect(rowsOf("Unpaid")).toEqual([
      ["Up to 7 days", "2", "$425"],
      ["8 to 30 days", "1", "$395"],
      ["Over 30 days", "1", "$420"],
    ]);
  });

  it('Given money unpaid but none over 30 days, then the card says only "$820 is waiting"', async () => {
    answer({ unpaid: unpaidOf(82_000) });

    await open();

    expect(says("Unpaid")).toBe("$820 is waiting");
  });

  it('Given nothing unpaid, then the card says "No customer owes you money", with no bar, rows or button', async () => {
    answer({ unpaid: unpaidOf(0) });

    await open();

    expect(says("Unpaid")).toBe("No customer owes you money");
    expect(rowsOf("Unpaid")).toEqual([]);
    expect(drawn(unpaidCard())).toEqual([]);
    expect(controls(unpaidCard())).toEqual([]);
  });

  it('Given the owner presses "See unpaid jobs", then Jobs opens on its Unpaid view', async () => {
    await open();

    await press(linkNamed(SEE) ?? button(SEE));

    expect(url()).toBe("/jobs?view=unpaid");
  });

  it('Given Jobs shows another business, or the person has no `job.close` in this one, then there is no "See unpaid jobs"', async () => {
    const see = () => linkNamed(SEE) ?? button(SEE);
    await open();
    const withRight = Boolean(see());
    freshPage();
    signIn({ [A]: OWNER });
    await open();
    const noClose = [says("Unpaid"), see()];
    freshPage();
    // Jobs shows A (the first with job.view_all), Insights shows B.
    signIn({ [A]: ["job.view_all", "job.close"], [B]: ["analytics.view_all", "job.close"] });

    await open();

    expect(withRight).toBe(true);
    expect(noClose).toEqual(["$1,240 is waiting, $420 for over a month", undefined]);
    expect([says("Unpaid"), see()]).toEqual([
      "$1,240 is waiting, $420 for over a month",
      undefined,
    ]);
  });
});

describe("insights: estimates card", () => {
  it('Given 6 of the last 10 estimates approved, then the card says "6 of your last 10 became jobs", with ten squares and a row per result with its count and money', async () => {
    await open();

    expect(says("Estimates")).toBe("6 of your last 10 became jobs");
    expect(drawn(estimateCard()).filter((one) => one.closest("li") === null)).toHaveLength(10);
    expect(rowsOf("Estimates")).toEqual([
      ["Approved", "6", "$2,180"],
      ["Waiting", "2", "$860"],
      ["Declined", "2", "$640"],
    ]);
  });

  it('Given one sent estimate, then the card says "Your one estimate became a job", "is waiting" or "was declined"', async () => {
    const said: string[] = [];
    for (const one of [estimatesOf(1, 0, 0), estimatesOf(0, 1, 0), estimatesOf(0, 0, 1)]) {
      freshPage();
      answer({ estimates: one });
      await open();
      said.push(says("Estimates"));
    }

    expect(said).toEqual([
      "Your one estimate became a job",
      "Your one estimate is waiting",
      "Your one estimate was declined",
    ]);
  });

  it('Given no sent estimate, then the card says "No estimates sent yet", with no squares or rows', async () => {
    answer({ estimates: estimatesOf(0, 0, 0) });

    await open();

    expect(says("Estimates")).toBe("No estimates sent yet");
    expect(rowsOf("Estimates")).toEqual([]);
    expect(drawn(estimateCard())).toEqual([]);
  });

  it('Given 1 of the last 4 estimates approved, then the card says "1 of your last 4 became a job"', async () => {
    answer({ estimates: estimatesOf(1, 2, 1) });

    await open();

    expect(says("Estimates")).toBe("1 of your last 4 became a job");
  });

  it('Given 2 waiting estimates, then the Estimates card has the button "Follow up on 2", and pressing it opens Jobs on those jobs', async () => {
    await open();
    const said = controls(estimateCard()).map(read);

    await press(followUp());

    expect(said).toEqual(["Follow up on 2"]);
    expect(url()).toBe("/jobs?estimates=waiting");
  });

  it("Given none is waiting, or no estimate was sent, then there is no button", async () => {
    await open();
    const withWaiting = controls(estimateCard()).length;
    const without: number[] = [];
    for (const estimates of [estimatesOf(6, 0, 4), estimatesOf(0, 0, 0)]) {
      freshPage();
      answer({ estimates });
      await open();
      expect(estimateCard()).toBeDefined();
      without.push(controls(estimateCard()).length);
    }

    expect(withWaiting).toBe(1);
    expect(without).toEqual([0, 0]);
  });

  it("Given Jobs shows another business, or the person has no `job.close` in this one, then there is no button", async () => {
    await open();
    const withRight = Boolean(followUp());
    freshPage();
    signIn({ [A]: OWNER });
    await open();
    const noClose = [says("Estimates"), followUp()];
    freshPage();
    // Jobs shows A (the first with job.view_all), Insights shows B.
    signIn({ [A]: ["job.view_all", "job.close"], [B]: ["analytics.view_all", "job.close"] });

    await open();

    expect(withRight).toBe(true);
    expect(noClose).toEqual(["6 of your last 10 became jobs", undefined]);
    expect([says("Estimates"), followUp()]).toEqual(["6 of your last 10 became jobs", undefined]);
  });
});

describe("insights: both cards", () => {
  it("Given either card, then each value can be read as text, with a screen reader and without color", async () => {
    await open();

    const unpaid = heard(unpaidCard()).join(" ");
    const estimates = heard(estimateCard()).join(" ");

    for (const value of ["Up to 7 days 2 $425", "8 to 30 days 1 $395", "Over 30 days 1 $420"]) {
      expect(unpaid).toContain(value);
    }
    for (const value of ["Approved 6 $2,180", "Waiting 2 $860", "Declined 2 $640"]) {
      expect(estimates).toContain(value);
    }
  });

  it("Given an earlier month, then the cards still show today's numbers and say so", async () => {
    await open("/insights?month=2026-11");

    expect(read(topic("Unpaid today"))).toContain("$1,240 is waiting");
    expect(read(topic("Estimates today"))).toContain("6 of your last 10 became jobs");
    expect(sentTo("getMoneyToActOn")).toEqual([{ businessId: A }]);
  });

  it("Given a month with no job yet, then the cards still show", async () => {
    const value = finishedValue("2026-12");
    const none = { ...value.numbers, jobsDone: 0, jobsCanceled: 0 };
    api.answers.getOwnerInsights = () => ok({ ...value, isRunning: true, numbers: none });

    await open();

    expect(shown()).toContain("No collected revenue in this period");
    expect(says("Unpaid")).toBe("$1,240 is waiting, $420 for over a month");
    // The empty words and the cards stand in one spaced column, as the cards of any month do.
    const row = unpaidCard()?.parentElement?.parentElement;
    const column = row?.parentElement;
    expect(heard(column)).toContain("No collected revenue in this period");
    expect(column?.style.gap).toBe("var(--space-xl)");
  });

  it("Given fewer than 10 jobs ever, or one tech's page, then the cards don't show and are not asked for", async () => {
    await open();
    const control = sentTo("getMoneyToActOn").length;
    freshPage();
    api.sent.length = 0;
    api.answers.getOwnerInsights = () => ok(decemberValue({ firstJobs: threeJobs }));
    await open();
    const few = [sentTo("getMoneyToActOn").length, unpaidCard(), estimateCard()];
    freshPage();
    api.sent.length = 0;
    api.answers.getOwnerInsights = () =>
      ok({
        ...finishedValue("2026-11"),
        tech: { techId: DANI, name: "Dani", techPercent: 35 },
        techs: null,
      });

    await open(`/insights/techs/${DANI}?month=2026-11`);

    expect(control).toBe(1);
    expect(few).toEqual([0, undefined, undefined]);
    expect([sentTo("getMoneyToActOn").length, unpaidCard(), estimateCard()]).toEqual([
      0,
      undefined,
      undefined,
    ]);
  });

  it("Given the read fails, then a card says it couldn't load with Try again, and the rest of Insights stays", async () => {
    api.answers.getMoneyToActOn = () => failed("internal");
    await open();
    const failedPage = shown();
    api.answers.getMoneyToActOn = () => ok(moneyValue());

    await press(button("Try again"));

    expect(failedPage).toMatch(/couldn't load/i);
    expect(failedPage).toContain("Where the money went");
    expect(failedPage).toContain("Job types");
    expect(says("Unpaid")).toBe("$1,240 is waiting, $420 for over a month");
  });

  it("Given another business is picked, then the first one's money never shows under it", async () => {
    await open();
    const before = says("Unpaid");
    api.answers.getMoneyToActOn = never;

    await changeBusinesses({ [B]: [...OWNER, "job.close"] });

    expect(before).toBe("$1,240 is waiting, $420 for over a month");
    expect(sentTo("getMoneyToActOn").at(-1)).toEqual({ businessId: B });
    expect(shown()).not.toContain("$1,240");
    expect(shown()).not.toContain("became jobs");
  });
});
