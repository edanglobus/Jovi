// Spec: agent-os/specs/2026-12-24-0143-phone-insights (B461): how Insights, one tech and the four parts are wired, and
// that both apps use the shared words. Screens don't load in node, so they are read from disk; what they show is in
// insights.test.ts, tech-insights.test.ts and owner-reads.test.ts.
import * as shared from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { en } from "../../i18n/en";

// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const repo = new URL("../../../../../", import.meta.url);
/** The file's code without comments; a file that is not there yet is empty. */
const inRepo = (path: string) => {
  const url = new URL(path, repo);
  if (!fs.existsSync(url)) return "";
  return fs.readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
};
const read = (path: string) => inRepo(`apps/mobile/src/${path}`);
const feature = (path: string) => read(`features/insights/${path}`);

const SCREENS = ["InsightsScreen", "TechScreen", "InsightsPartScreen"];
const CARDS = ["OwnerCards", "TechCards", "FirstJobs"];
const screens = () => SCREENS.map((name) => feature(`screens/${name}.tsx`));
const cards = () => CARDS.map((name) => feature(`components/${name}.tsx`));
/** All the owner's files, each of them there. */
function owner() {
  const all = [
    ...screens(),
    ...cards(),
    feature("hooks/use-owner-month.ts"),
    feature("insights.ts"),
  ];
  expect(all.map((code) => code !== "")).toEqual(all.map(() => true));
  return all.join("\n");
}

describe("the pages", () => {
  it("Given the owner taps a tech or a part, then its page is a route with its screen, not a sheet", () => {
    const layout = read("app/_layout.tsx");
    const line = (name: string) =>
      layout.split("<Stack.Screen").find((part) => part.includes(`name="${name}"`)) ?? "";

    expect(read("app/insights/techs/[techId].tsx")).toMatch(/<TechScreen\b/);
    expect(read("app/insights/parts/[part].tsx")).toMatch(/<InsightsPartScreen\b/);
    for (const name of ["insights/techs/[techId]", "insights/parts/[part]"]) {
      expect(line(name), name).not.toBe("");
      expect(line(name)).not.toMatch(/presentation|sheetOptions/);
    }
  });

  // Spec: agent-os/specs/2026-12-26-1610-phone-customers-back (B465).
  it("Given Customers who come back and Call again, then each is a route with its screen, not a sheet", () => {
    const layout = read("app/_layout.tsx");
    const line = (name: string) =>
      layout.split("<Stack.Screen").find((part) => part.includes(`name="${name}"`)) ?? "";

    expect(read("app/insights/customers.tsx")).toMatch(/<ReturningCustomersScreen\b/);
    expect(read("app/insights/call-again.tsx")).toMatch(/<CallAgainScreen\b/);
    for (const name of ["insights/customers", "insights/call-again"]) {
      expect(line(name), name).not.toBe("");
      expect(line(name)).not.toMatch(/presentation|sheetOptions/);
    }
  });

  it("Given Insights, then only the first card is tinted", () => {
    owner();

    for (const code of cards()) {
      const tinted = code.match(/<ChartCard\b[^>]*\btint\b[^>]*>/g) ?? [];
      expect(tinted).toHaveLength(1);
      expect(tinted[0]).toMatch(/\bkept\b/);
    }
  });

  it("Given a part that is none of the four, or a month that is no month, then Insights shows, not an empty page", () => {
    const code = feature("screens/InsightsPartScreen.tsx") + read("app/insights/parts/[part].tsx");

    expect(code).toMatch(/\bpartOf\(/);
    expect(code).toMatch(/<InsightsScreen\b|<Redirect\b[^>]*\/insights/);
  });

  it("Given an id that is no tech of this business, then the page has the way back", () => {
    expect(feature("screens/TechScreen.tsx")).toMatch(/\bback=\{/);
  });

  // Spec: agent-os/specs/2026-12-26-0230-owner-no-split-words (B690)
  it("Given one tech's page, then the team it read, and if the person may read it, go to techPage", () => {
    const hook = feature("hooks/use-owner-month.ts");
    const screen = feature("screens/TechScreen.tsx");

    expect(hook).toMatch(/techOwnerOptions\(/);
    expect(hook).toMatch(/team: \{ canRead: canCall, isOwner\b/);
    expect(screen).toMatch(/\bteam\b[^=]*\} = useTechMember\(/);
    expect(screen).toMatch(/techPage\(\{[^}]*\bteam\b[^}]*\}\)/);
  });

  it("Given no job yet, then the outlines show, and New job opens the New job sheet for this business", () => {
    const first = feature("components/FirstJobs.tsx");

    expect(first).toMatch(/<OutlineChart\b[^>]*look="line"/);
    expect(first).toMatch(/<OutlineChart\b[^>]*look="bars"/);
    expect(first).toMatch(/<ProgressBar\b[^>]*\bsteps\b/);
    expect(owner()).toMatch(/newJobRoute\(|"\/new-job"/);
  });

  it("Given the page shows again or the app comes to the front, then it is read again", () => {
    const hook = feature("hooks/use-owner-month.ts");

    expect(hook).toMatch(/\buseReadAgain\(userId/);
    expect(hook).toMatch(/\buseAppActive\(\)/);
  });

  it("Given another person signs in, then the month starts again: the key has the person", () => {
    for (const screen of screens()) expect(screen).toMatch(/key=\{[^}]*\buserId\b/);
  });

  it("Given 320 wide or large text, then cards stack and nothing is cut; also at 393 nothing scrolls sideways", () => {
    const code = owner();

    // What stacks at which size: packages/ui, by its own tests.
    for (const part of ["ChartCard", "StatStrip", "ColumnChart", "BarList", "HeatGrid"]) {
      expect(code).toContain(`<${part}`);
    }
    expect(code).not.toMatch(/<(ScrollView|FlatList|SectionList)\b[^>]*\bhorizontal\b/);
    expect(code).not.toMatch(/\bwidth: \d{3,}/);
  });

  it("Given any of these screens, then no time on job, no pay per hour and no customer's name shows", () => {
    const words = Object.entries(en)
      .filter(([key]) => key.startsWith("insights."))
      .map(([, text]) => JSON.stringify(text))
      .join("\n");

    expect(owner()).not.toMatch(/customerName|address|minutes|perHour|timeOnJob/i);
    expect(words).not.toMatch(/\ban hour\b|per hour|time on (the )?job/i);
  });

  it("Given the old This month, then its hook and words are gone", () => {
    const keys = Object.keys(en);

    expect(feature("hooks/use-month-insights.ts")).toBe("");
    expect(feature("insights.ts")).not.toContain("insightTiles");
    for (const key of ["insights.avgTicket", "insights.openOwnLine", "insights.pickMonth"]) {
      expect(keys).not.toContain(key);
    }
  });
});

describe("shared", () => {
  const { insightTexts = {} } = shared as unknown as { insightTexts?: Record<string, unknown> };

  it("Given `insightTexts` and `ownerInsightWords` in `@jovi/shared`, then both apps use them, and neither has a second copy of a shared word or rule", () => {
    const keys = Object.keys(insightTexts);
    const apps = ["apps/mobile/src/i18n/en.ts", "apps/web/src/i18n/en.ts"].map(inRepo);
    const rules = [feature("insights.ts"), inRepo("apps/web/src/features/insights/owner.ts")];

    expect(keys.length).toBeGreaterThan(0);
    for (const code of apps) {
      expect(code).toContain("...insightTexts");
      expect(keys.filter((key) => code.includes(`"${key}":`))).toEqual([]);
    }
    expect(en).toMatchObject(insightTexts);
    for (const code of rules) expect(code).toMatch(/\bownerInsightWords\(/);
  });

  // Spec: agent-os/specs/2026-12-25-1946-phone-insights-cards (B593).
  it("Given the words both apps say, then they are in `insightTexts`, and neither app has a second copy", () => {
    const both = {
      "insights.nothingUnpaid": "No customer owes you money",
      "insights.becameJobs": {
        one: "1 of your last {counted} became a job",
        other: "{count} of your last {counted} became jobs",
      },
      "insights.oneEstimate.became_job": "Your one estimate became a job",
      "insights.oneEstimate.waiting": "Your one estimate is waiting",
      "insights.oneEstimate.declined": "Your one estimate was declined",
      "insights.noEstimates": "No estimates sent yet",
      "insights.toActOnError": "Unpaid money and estimates couldn't load",
    };
    const apps = ["apps/mobile/src/i18n/en.ts", "apps/web/src/i18n/en.ts"].map(inRepo);

    expect(insightTexts).toMatchObject(both);
    for (const code of apps) {
      expect(code).toContain("...insightTexts");
      expect(Object.keys(both).filter((key) => code.includes(`"${key}":`))).toEqual([]);
    }
  });

  // Spec: agent-os/specs/2026-12-26-1610-phone-customers-back (B465).
  it("Given the words and rules both apps use, then they are in `insightTexts` and `returningCustomerWords`, and neither app has a second copy", () => {
    const both = [
      "comeBack",
      "comeBackError",
      "cameFromPast",
      "toCallAgain",
      "toCallAgainToday",
      "callAgainError",
      "wentQuiet",
      "nobodyQuiet",
      "jobsLastIn",
      "callName",
      "seeAll",
      "seeFirst",
      "keptFromPast",
      "jobsOf",
      "moreBooked",
      "newAndReturning",
      "shareFromPast",
      "shareAgainst.same",
      "shareAgainst.more",
      "shareAgainst.fewer",
      "cameBack",
      "newCustomers",
      "percent",
      "bestCustomers",
      "usedYou",
      "bringsBack",
      "afterType",
      "byFirstTech",
      "afterTech",
      "cameBackOf",
    ].map((key) => `insights.${key}`);
    const apps = ["apps/mobile/src/i18n/en.ts", "apps/web/src/i18n/en.ts"].map(inRepo);
    const rules = [
      feature("customers-back.ts"),
      inRepo("apps/web/src/features/insights/returning-customers.ts"),
    ];

    expect(both.filter((key) => !(key in insightTexts))).toEqual([]);
    for (const code of apps) expect(both.filter((key) => code.includes(`"${key}":`))).toEqual([]);
    for (const code of rules) {
      expect(code).toMatch(/\breturningCustomerWords\(/);
      // The month of a last job and the number to call are worked out in the shared rules.
      expect(code).not.toMatch(/\bbusinessClock\(|\bcallUrl\(|MONTHS_IN_YEAR/);
    }
  });

  it("Given My month's chart, then its line is sized by the shared function, not by its own copy", () => {
    expect(feature("my-month.ts")).not.toMatch(/\bhigh - low\b/);
  });
});
