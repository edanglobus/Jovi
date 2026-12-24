// Spec: agent-os/specs/2026-12-24-0040-phone-calendar-v4 (B506): how the page is wired. Screens, hooks and route
// files don't load in node, so they are read from disk. What the page says and asks: day-list.test.ts,
// calendar-read.test.ts and calendar.test.ts.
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
const src = new URL("../../", import.meta.url);
const isThere = (path: string) => fs.existsSync(new URL(path, src));
/** The file's code without comments; a file that is not there yet is empty. */
const read = (path: string) =>
  isThere(path)
    ? fs.readFileSync(new URL(path, src), "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "")
    : "";

const part = (name: string) => read(`features/calendar/components/${name}.tsx`);
const screen = () => read("features/calendar/screens/CalendarScreen.tsx");
const hook = () => read("features/calendar/hooks/use-calendar.ts");
const jobsTab = () => read("app/(tabs)/jobs.tsx");
const route = () => read("app/calendar.tsx");
/** Where each part starts in the code; a part that is not there is -1. */
const places = (code: string, parts: string[]) => parts.map((one) => code.indexOf(one));
const sorted = (list: number[]) => [...list].sort((a, b) => a - b);

describe("way in", () => {
  it("Given Jobs, when the calendar button is pressed, then the calendar opens; the button is at the end of the title, beside Customers", () => {
    const button = part("CalendarButton");
    const layout = read("app/_layout.tsx");
    const line = layout.split("<Stack.Screen").find((one) => one.includes('name="calendar"')) ?? "";

    expect(jobsTab()).toMatch(/titleAction=\{\s*<CalendarButton\b/);
    expect(jobsTab()).toMatch(/<CustomersLink\b/);
    expect(button).toContain("canOpenCalendar(");
    expect(button).toMatch(/<IconButton\b[\s\S]*icon="calendar"/);
    expect(jobsTab() + button).toMatch(/\.push\((?:"\/calendar"|calendarRoute)\)/);
    expect(route()).toMatch(/<CalendarScreen\b/);
    // A page of someone signed in, not a sheet.
    expect(line).not.toBe("");
    expect(line).not.toMatch(/presentation|sheetOptions/);
    expect(layout.indexOf('name="calendar"')).toBeGreaterThan(
      layout.indexOf('guard={screen === "tabs"}'),
    );
  });

  it('Given the calendar, when "‹ Jobs" is pressed, then Jobs shows again', () => {
    expect(screen()).toMatch(/back=\{\{\s*label: t\("tabs\.jobs"\),\s*onPress: /);
    expect(screen()).toMatch(/\.back\(\)/);
    expect(en["tabs.jobs"]).toBe("Jobs");
  });
});

describe("the page", () => {
  it("Given two businesses, then their chips are above the week strip and the tech chips under it, in the same component", () => {
    const code = screen();
    const [first, strip] = places(code, ["<FilterChips", "<WeekStrip"]) as [number, number];
    const second = code.indexOf("<FilterChips", first + 1);

    expect([first, strip, second]).not.toContain(-1);
    expect([first, strip, second]).toEqual(sorted([first, strip, second]));
    expect(code).toContain("businessChips(");
    expect(code).toContain("pickBusiness(");
    expect(code).toContain("useBusinessNames(");
  });

  it("Given the state of the read, then the page takes its parts and words from it", () => {
    const code = screen() + hook();

    expect(code).toContain("calendarState(");
    expect(code).toContain("pageParts(");
    expect(code).toContain("stateWords(");
    expect(screen()).toMatch(/<StateCard\b/);
    expect(screen()).toMatch(/\.refetch\(\)|\bretry\b|\breadAgain\b/);
  });

  it("Given a job with no tech, when Assign is pressed, then its sheet's route is pushed, read with the job's name", () => {
    const card = part("JobCard");

    expect(card).toMatch(/<Button\b[\s\S]*aria-label=/);
    expect(card).toMatch(/<Avatar\b/);
    expect(card + screen()).toMatch(/\.push\(/);
  });

  it("Given a free hour ahead, when pressed, then New job opens with the values of that hour", () => {
    expect(screen() + part("EmptyDay")).toMatch(/pathname: "\/new-job", params: newJobParams\(/);
  });

  it("Given the page, then its end has the phone's bottom room under it", () => {
    const ends = screen()
      .split("contentContainerStyle=")
      .slice(1)
      .map((one) => one.slice(0, 160));

    expect(screen()).toContain("useSafeAreaInsets()");
    expect(ends).not.toEqual([]);
    expect(ends.filter((end) => !end.includes("paddingBottom: bottom"))).toEqual([]);
  });

  it("Given another person signs in, then the page starts new", () => {
    expect(screen()).toMatch(/key=\{[^}]*\buserId\b/);
  });
});

describe("read again", () => {
  it("Given the screen or the app comes to the front, then the week is read again; in front every 15 s, in the back not at all", () => {
    const code = hook();

    expect(code).toContain("weekQuery(");
    expect(code).toMatch(/refetchInterval:[\s\S]*refreshEvery\(\{/);
    expect(code).toContain("useAppActive()");
    expect(code).toMatch(/useIsFocused\(\)|useFocusEffect\(/);
    // An interval alone waits 15 s first: coming to the front must read at once.
    expect(code).toMatch(/\.refetch\(\)|refetch\(\)|again\.current\(\)/);
  });
});

describe("a card that is pressed", () => {
  // What `jobRowRoute` gives for a calendar job: features/search/search.test.ts.
  it("Given a card, when pressed, then the job opens as it does from Jobs: the route gives the page `jobRowRoute`", () => {
    expect(read("features/search/index.ts")).toMatch(/\bjobRowRoute\b/);
    expect(route()).toContain("jobRowRoute(");
  });
});

describe("the old calendar", () => {
  it("Given the new page, then the old grid, sheet and words are gone", () => {
    const old = ["Block", "BusinessCalendar", "DayGrid", "WeekGrid", "HourGrid", "SlotSheet"];
    const words = Object.keys(en).filter((key) =>
      /^calendar\.(slot\.|list$|calendar$|week$|weekRange|legend)/.test(key),
    );

    expect(old.filter((name) => isThere(`features/calendar/components/${name}.tsx`))).toEqual([]);
    expect(isThere("features/calendar/components/looks.ts")).toBe(false);
    expect(words).toEqual([]);
  });
});
