// Spec: agent-os/specs/2026-12-23-2125-phone-my-month (B462): how My month and My week are wired. Screens and
// route files don't load in node, so they are read from disk; what they show is in the other tests here.
import { describe, expect, it } from "vitest";
import { en } from "../../i18n/en";

interface Entry {
  name: string;
  isDirectory(): boolean;
}
// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
  readdirSync(path: URL, options: { withFileTypes: true }): Entry[];
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const src = new URL("../../", import.meta.url);
/** The file's code without comments; a file that is not there yet is empty. */
const read = (path: string) => {
  const url = new URL(path, src);
  if (!fs.existsSync(url)) return "";
  return fs.readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
};
/** Every code file of a feature, without its tests and its fakes. */
const files = (dir: string): string[] =>
  fs.readdirSync(new URL(`${dir}/`, src), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return files(path);
    const isCode = /\.tsx?$/.test(entry.name) && !/\.test\.ts$|^fake-/.test(entry.name);
    return isCode ? [path] : [];
  });
const month = () => read("features/insights/screens/MyMonthScreen.tsx");
const week = () => read("features/insights/screens/MyWeekScreen.tsx");
/** My month, My week and Compare, and what they share: not the owner's Insights (B461). */
const OWN =
  /\/(my-(month|week)|compare|own-pay|use-own-(month|week)|use-read-again|My(Month|Week)Screen|(Month|Week|Compare)Cards|OwnPayPage)\.tsx?$/;
const code = () =>
  files("features/insights")
    .filter((path) => OWN.test(path))
    .map(read)
    .join("\n");

describe("routes", () => {
  it("Given My month and My week, then each is a page with its screen, not a sheet", () => {
    const layout = read("app/_layout.tsx");
    const line = (name: string) =>
      layout.split("<Stack.Screen").find((part) => part.includes(`name="${name}"`)) ?? "";

    expect(read("app/my-month.tsx")).toMatch(/<MyMonthScreen\b/);
    expect(read("app/my-week.tsx")).toMatch(/<MyWeekScreen\b/);
    for (const name of ["my-month", "my-week"]) {
      expect(line(name)).not.toBe("");
      expect(line(name)).not.toMatch(/presentation|sheetOptions/);
    }
  });
});

describe("the page", () => {
  it("Given December 22 with 4 priced booked jobs, then only the first card is tinted", () => {
    const tinted = code().match(/<ChartCard\b[^>]*\btint\b[^>]*>/g) ?? [];

    expect(tinted.length).toBeGreaterThan(0);
    for (const card of tinted) expect(card).toContain("earned");
  });

  it("Given another person signs in, then the month, the chip and the week start again: the key has the person", () => {
    for (const screen of [month(), week()]) expect(screen).toMatch(/key=\{[^}]*\buserId\b/);
  });

  it("Given a settle-up day, then it is read under the key History and My settle-ups use, and the names under `myBusinesses` in shell", () => {
    const door = read("features/shell/index.ts");
    const settleUps = files("features/settle-ups").map(read).join("\n");

    expect(code()).toContain('"historyMonths"');
    expect(read("features/insights/hooks/use-own-month.ts")).toContain(
      "useReadAgain(userId, SETTLE_UP_DAYS)",
    );
    expect(door).toMatch(/\buseBusinessNames?\b/);
    expect(settleUps).not.toContain('"myBusinesses"');
  });

  it("Given 320 wide or large text, then cards stack and big amounts shrink to one line, and only the chips scroll sideways", () => {
    const own = code();

    // What stacks at which size: MonthGrid and NumberColumns in packages/ui, by their own tests.
    expect(own).toMatch(/<MonthGrid\b/);
    expect(own).toMatch(/<NumberColumns\b/);
    // In the page, or in the card that draws the big amount.
    expect(own + read("../../../packages/ui/src/components/ChartCard.tsx")).toContain(
      "adjustsFontSizeToFit",
    );
    expect(own).not.toMatch(/<(ScrollView|FlatList|SectionList)\b[^>]*\bhorizontal\b/);
    expect(own).toContain("<FilterChips");
  });

  it("Given any of these screens, then no time on job, no pay per hour and no customer shows", () => {
    const own = code();
    const words = Object.entries(en)
      .filter(([key]) => /^(myMonth|myWeek|compare)\./.test(key))
      .map(([, text]) => JSON.stringify(text))
      .join("\n");

    expect(month()).not.toBe("");
    expect(week()).not.toBe("");
    expect(own).not.toMatch(/customer|address|minutes|\bhours?\b|perHour|timeOnJob/i);
    expect(words).not.toMatch(/customer|\ban hour\b|per hour|time on (the )?job/i);
  });
});
