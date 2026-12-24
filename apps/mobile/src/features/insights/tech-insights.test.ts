// Spec: agent-os/specs/2026-12-24-0143-phone-insights (B461), "One tech". Assumed door of insights.ts:
//   techPage({ techId, read, month, canOpen, phone }), all one tech's page shows. phone: E.164, or null when it is not
//     there, not allowed or not read
//   gives { name, line, call { label, url } | null, body } (name and line null while nothing is read), body by `kind`:
//     loading, refused and failed as Insights; missing { text }: no tech of this business
//     month { stale, kept, team, months, jobTypes }: a card that is not there is null
import type { OwnerInsights } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { CAR_KEY, DANI, daniValue, finishedValue, LOCKOUT, numbersOf } from "./fake-owner";
import { techPage } from "./insights";

const pageOf = (data: OwnerInsights, parts: Record<string, unknown> = {}) =>
  techPage({
    techId: DANI,
    read: { data, errorCode: null, isPending: false },
    month: null,
    canOpen: true,
    phone: null,
    ...parts,
  });
function cards(data: OwnerInsights) {
  const { body } = pageOf(data);
  if (body.kind !== "month") throw new Error(`the page is ${body.kind}`);
  return body;
}
type Next = NonNullable<OwnerInsights["nextToTechs"]>;
type Team = NonNullable<Next["team"]>;
const dani = daniValue();
/** Dani's December with the team's part changed; null: no team to compare with. */
function withTeam(parts: Partial<Team> | null): OwnerInsights {
  const { nextToTechs } = dani;
  if (!nextToTechs?.team) throw new Error("Dani's answer has a team");
  const team = parts && { ...nextToTechs.team, ...parts };
  return daniValue({ nextToTechs: { ...nextToTechs, team } });
}

describe("one tech", () => {
  it('Given Dani at 35%, then the header says "December, 35% share"; with no percent only the month', () => {
    const tech = { techId: DANI, name: "Dani", techPercent: null };

    const [known, unknown] = [dani, daniValue({ tech })].map((one) => pageOf(one));

    expect(known).toMatchObject({ name: "Dani", line: "December, 35% share" });
    expect(unknown).toMatchObject({ name: "Dani", line: "December" });
  });

  it('Given Dani\'s December, then the card says "You kept from Dani\'s jobs", "$4,047" and "32 jobs, $7,135 charged, $2,179 to Dani"', () => {
    const numbers = numbersOf(713500, 404700, 217900, 32, 3);

    const { kept } = cards(daniValue({ numbers }));

    expect(kept).toMatchObject({
      topic: "You kept from Dani's jobs",
      title: "$4,047",
      line: "32 jobs, $7,135 charged, $2,179 to Dani",
    });
  });

  it("Given each `jobs` and `bill` of the team, then the title has its own words, and `bill` null leaves its half out", () => {
    const jobs = ["more", "same", "fewer"] as const;
    const bills = ["bigger", "same", "smaller"] as const;
    const titleOf = (parts: Partial<Team>) => cards(withTeam(parts)).team?.title ?? "";

    const all = jobs.flatMap((one) => bills.map((bill) => titleOf({ jobs: one, bill })));
    const halves = jobs.map((one) => titleOf({ jobs: one, bill: null }));

    expect(all[0]).toBe("More jobs than the team average, and a bigger bill");
    expect(new Set([...all, ...halves]).size).toBe(12);
    for (const title of all) expect(title).toMatch(/\bbill\b/);
    for (const title of halves) {
      expect(title).toMatch(/\bjobs\b/i);
      expect(title).not.toMatch(/\bbill\b/);
    }
  });

  it('Given a team average of 290 and 17 tenths, then "Team average 29" and "Team average 1.7" show, each with a mark on its bar; given `team` null, no such card', () => {
    const { team } = cards(dani);
    const alone = cards(withTeam(null)).team;

    expect(team?.topic).toBe("Next to your other techs");
    expect(team?.rows.map(({ label, value, line }) => [label, value, line])).toEqual([
      ["Jobs done", "32", "Team average 29"],
      ["Average job", "$223", "Team average $219"],
      ["Canceled", "3", "Team average 1.7"],
    ]);
    const ratios = team?.rows.map(({ size = 0, mark = 0 }) => mark / size) ?? [];
    expect(ratios[0]).toBeCloseTo(29 / 32);
    expect(ratios[1]).toBeCloseTo(21914 / 22297);
    expect(ratios[2]).toBeCloseTo(1.7 / 3);
    for (const { size = -1, mark = -1 } of team?.rows ?? []) {
      expect(Math.min(size, mark)).toBeGreaterThan(0);
      expect(Math.max(size, mark)).toBeLessThanOrEqual(1);
    }
    expect(alone).toBeNull();
  });

  it('Given `bestMonth` November, then "November was the best month with Dani" and only its column is blue; December while it runs is "the best month so far"; null names none', () => {
    const monthsWith = (bestMonth: string | null) =>
      cards(daniValue({ whereMoneyWent: { ...dani.whereMoneyWent, bestMonth } })).months;
    const blue = (months: ReturnType<typeof monthsWith>) =>
      months.columns
        .filter(({ bars }) => bars.some(({ tone }) => tone !== "gray"))
        .map(({ id }) => id);

    const [november, now, none] = ["2026-11", "2026-12", null].map(monthsWith);

    if (!november || !now || !none) throw new Error("no card");
    expect(november).toMatchObject({
      topic: "What you kept, by month",
      title: "November was the best month with Dani",
    });
    expect(now.title).toMatch(/December.*the best month so far/);
    expect(none.title).toBe("What you kept, by month");
    expect([november, now, none].map(blue)).toEqual([["2026-11"], ["2026-12"], []]);
    expect(november.columns).toHaveLength(6);
    expect(november.columns[4]?.title).toMatch(/November.*\$6,400/);
  });

  it('Given `mostDoneIds` with two, one or none, then "Mostly Lockout and Car key", "Mostly Lockout", or no card', () => {
    const typesWith = (mostDoneIds: string[]) =>
      cards(daniValue({ jobTypes: { ...dani.jobTypes, mostDoneIds } })).jobTypes;

    const [two, one, none] = [[LOCKOUT, CAR_KEY], [LOCKOUT], []].map(typesWith);

    expect(two).toMatchObject({ topic: "Job types", title: "Mostly Lockout and Car key" });
    expect(one?.title).toBe("Mostly Lockout");
    expect(none).toBeNull();
    // The name with its jobs, said in words.
    expect(two?.rows[0]).toMatchObject({
      label: "Lockout",
      value: "$1,131",
      count: { text: "12", words: "12 jobs" },
    });
  });

  it("Given `team.manage` and a phone, then Call opens the dialer with it; else there is no Call, and the page still shows when that read fails", () => {
    const withPhone = pageOf(dani, { phone: "+15125550163" });
    const without = pageOf(dani);

    // Who may ask for it, and a read that fails: owner-reads.test.ts.
    expect(withPhone.call).toEqual({ label: "Call", url: "tel:+15125550163" });
    expect(without.call).toBeNull();
    expect(without.body.kind).toBe("month");
  });

  it('Given an id that is no tech of this business, or not an id, then "This tech wasn\'t found" with the way back', () => {
    const gone = { data: { refused: "not_found" }, errorCode: null, isPending: false };
    const notAsked = { data: undefined, errorCode: null, isPending: true };

    const pages = [pageOf(dani, { read: gone }), pageOf(dani, { techId: "dani", read: notAsked })];

    // The way back is in the page's frame: owner-screens.test.ts.
    for (const page of pages) {
      expect(page).toMatchObject({ name: null, line: null, call: null });
      expect(page.body).toMatchObject({
        kind: "missing",
        text: expect.stringContaining("This tech wasn't found"),
      });
    }
  });

  it('Given a tech with no job in the month, then "$0" and "No finished jobs in December" show, with no job types', () => {
    const none = numbersOf(0, 0, 0, 0, 0);
    const jobTypes = { title: { kind: "no_jobs" as const }, mostDoneIds: [], rows: [] };

    const page = cards(daniValue({ numbers: none, expected: null, jobTypes }));

    expect(page.kept.title).toBe("$0");
    expect(page.kept.line).toBe("No finished jobs in December");
    expect(page.jobTypes).toBeNull();
  });

  it("Given a finished month, then the header names it", () => {
    const { month, isRunning, throughDay } = finishedValue("2026-11");

    const page = pageOf(daniValue({ month, isRunning, throughDay, expected: null }));

    expect(page.line).toBe("November, 35% share");
  });
});
