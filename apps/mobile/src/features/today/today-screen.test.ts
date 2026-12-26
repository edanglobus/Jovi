// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352): how Today is wired. Screens and hooks don't
// load in node, so they are read from disk. What the parts say and do is tested as plain functions.
//
// Assumed: `screens/TodayScreen.tsx` draws one TabScreen, `const parts = todayParts(...)` and `parts.map(`.
import { describe, expect, it } from "vitest";

// The app has no @types/node, so type just the fs calls we use.
interface Entry {
  name: string;
  isDirectory(): boolean;
}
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
/** Every code file of a feature, without its tests. */
const files = (dir: string): string[] =>
  fs.readdirSync(new URL(`${dir}/`, src), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return files(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [read(path)] : [];
  });
const code = (feature: string) => files(`features/${feature}`).join("\n");

const route = () => read("app/(tabs)/today.tsx");
const screen = () => read("features/today/screens/TodayScreen.tsx");

describe("the page", () => {
  it("Given the Today tab, then its route only renders the feature's screen", () => {
    expect(route()).toMatch(/<TodayScreen \/>/);
    expect(route().match(/from "/g)).toHaveLength(1);
    expect(read("features/today/index.ts")).toContain("TodayScreen");
  });

  it("Given anyone, then Today has no List / Calendar switch and no calendar, and uses nothing of `features/calendar`", () => {
    const today = `${route()}\n${code("today")}`;

    expect(screen()).not.toBe("");
    expect(today).not.toMatch(/OwnerCalendars|TodaySwitch|TodayView|todayViews/);
    expect(today).not.toMatch(/from "[./]+\/(?:features\/)?calendar"/);
  });

  it("Given businesses left out, no network, or a saved action the API refused, then each notice shows over the parts as before, and Dismiss works", () => {
    const page = screen();
    const bar = read("features/tech-job/components/OutboxBar.tsx");

    // The offline bar is TabScreen's own (shell/phone-shell.test.ts).
    expect(page).toMatch(/<TabScreen\b[\s\S]*?\btab="today"/);
    expect(page).toContain("notice={<BusinessesLeftOutNotice />}");
    expect(page.indexOf("<OutboxBar")).toBeGreaterThan(-1);
    expect(page.indexOf("<OutboxBar")).toBeLessThan(page.indexOf("parts.map("));
    expect(bar).toMatch(/dismissAction\(/);
  });

  it("Given someone was invited while signed in, then the join sheet still opens over Today", () => {
    expect(screen()).toMatch(/<PendingJoin\b/);
  });
});

// Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs (B764).
describe("Do it now", () => {
  it("Given its dialog is open, when the lists are read again, then the job asked about stays: the page holds it, not the row", () => {
    expect(screen()).toMatch(/<DoNowDialog job=\{doingNow\}/);
    expect(screen()).toContain("onDoNow={setDoingNow}");
    expect(`${code("board")}\n${code("tech-job")}`).not.toContain("DoNowDialog");
  });
});

describe("presses on the owner's cards", () => {
  it("Given a late job, when Call Mike is pressed, then the phone's own app opens", () => {
    expect(code("board")).toContain("Linking.openURL(");
  });

  it("Given Job actions, when Open the job is pressed, then the sheet closes and the job's page opens", () => {
    const sheet = read("features/board/components/JobActionsSheet.tsx");
    const actions = read("features/board/components/BoardJobActions.tsx");

    expect(sheet).toMatch(/sheet\.open\b/);
    expect(actions).toMatch(/onClose\(\);[\s\S]{0,120}router\.push\(/);
  });

  it("Given an iPhone, when Cancel job is pressed, then the reason sheet opens only after Job actions is gone", () => {
    const actions = read("features/board/components/BoardJobActions.tsx");

    expect(actions).toMatch(/sheetHandoff[<(]/);
    expect(actions).toMatch(/onDismiss=\{\(\) => handoff\.dismissed\(cancel\.open\)\}/);
    // It is opened from the new rows: the old one is gone.
    expect(code("board")).not.toContain("BoardJobRow");
  });
});

describe("what goes", () => {
  it("Given the new Today, then the offers from notifications and the board's unavailable read are gone", () => {
    const old = [code("board"), code("tech-job")].join("\n");

    expect(old).not.toMatch(/\blistUnavailableTechs\b/);
    expect(old).not.toMatch(/\b(?:offerRows|TechOffers|listNotifications)\b/);
  });
});
