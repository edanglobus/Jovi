// Spec: agent-os/specs/2026-12-23-1646-phone-jobs-v4 (B505): how the Jobs screen is wired, and which
// state it shows after a failed reload. Screens and hooks don't load in node, so they are read from
// disk. What it says and asks: jobs-tab.test.ts.
import type { JobSearchPage } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { en } from "../../i18n/en";
import { jobsSearchKey } from "./jobs-read";
import { jobsListState } from "./search";

// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
/** The file's code without comments; a file that is not there yet is empty. */
const read = (path: string) => {
  const url = new URL(path, new URL("../../", import.meta.url));
  if (!fs.existsSync(url)) return "";
  return fs.readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
};

const screen = () => read("features/search/screens/JobsList.tsx");
const group = () => read("features/search/components/JobGroup.tsx");
const list = () => read("features/search/hooks/use-jobs-list.ts");

describe("the screen's parts", () => {
  it("Given Jobs, then it has the chips row, a card with a count per group and rows with one button", () => {
    const parts = { screen: screen(), group: group() };

    expect(parts.screen).toMatch(/<FilterChips\b/);
    expect(parts.screen).toMatch(/<JobGroup\b/);
    expect(parts.group).toMatch(/<GroupCard\b[^>]*\bcount=/);
    expect(parts.group).toMatch(/<ListRow\b/);
  });

  it("Given Jobs, then the search box says Name, phone or address", () => {
    const words = en["search.placeholder"];

    expect(words).toBe("Name, phone or address");
    expect(read("features/search/components/SearchBox.tsx")).toMatch(
      /<Input\b[\s\S]*icon="search"/,
    );
  });

  it("Given a late or not closed job with the tech's phone, when Call is pressed, then the phone's own app opens", () => {
    const code = screen() + group();

    expect(code).toContain("Linking.openURL(");
  });

  it("Given an iPhone, when Saved sets is pressed in the filter sheet, then it opens only after that sheet is gone", () => {
    const sheet = read("features/search/components/FilterSheet.tsx");

    expect(sheet).toMatch(/<BottomSheet\b[\s\S]*?\bonDismiss=\{onDismiss\}/);
    expect(sheet).toMatch(/onPress: onSavedSets\b/);
    const frame = read("features/shell/components/BottomSheet.tsx");
    expect(frame).toMatch(/<Modal\b[\s\S]*?onDismiss && \{ onDismiss \}/);
    expect(screen()).toMatch(/sheetHandoff[<(]/);
    expect(screen()).toMatch(
      /onSavedSets=\{\(\) => \{\s*setSheetOpen\(false\);\s*handoff\.hand\("sets", openSets\);\s*\}\}/,
    );
    expect(screen()).toMatch(/onDismiss=\{\(\) => handoff\.dismissed\(openSets\)\}/);
    expect(screen()).toMatch(/import \{[^}]*\bsheetHandoff\b[^}]*\} from "\.\.\/\.\.\/shell"/);
  });
});

describe("nothing to show (B541)", () => {
  it("Given no job at all, then New job shows only for someone who may create one, and a tech reads other words", () => {
    const code = read("features/search/components/NoJobs.tsx");

    expect(code).toMatch(/const newJob = useNewJobAction\(\);/);
    expect(code).toMatch(/newJob\?\.creates \? "search\.first" : "search\.firstTech"/);
    expect(code).toMatch(/newJob\?\.creates \? "search\.noneBody" : "search\.noneBodyTech"/);
    expect(code).toMatch(/newJob\.creates \? "newJob\.title" : "addJob\.title"/);
    expect(en["search.noneBody"]).toBe(
      "When a customer calls, add the job here and send it to a tech.",
    );
    expect(en["search.noneBodyTech"]).not.toContain("customer calls");
  });

  it("Given no job at all, then the list keeps its card: the first row, outline rows, and the mascot once (B561)", () => {
    const code = read("features/search/components/NoJobs.tsx");

    expect(read("features/search/components/ListState.tsx")).toContain("<NoJobs");
    expect(code).toMatch(/<GroupCard\b[\s\S]*<EmptyRow\b[\s\S]*<OutlineRows\b/);
    expect(code.match(/<Mascot\b/g)).toHaveLength(1);
    expect(en["search.first"]).toBe("Your first job goes here");
  });

  it("Given nothing to search in, then the search box and chips are gone", () => {
    expect(screen()).toMatch(/isQuiet\(state, typed, filters\) \? undefined : /);
  });
});

describe("another business or person", () => {
  it("Given a search and picks, when the business or the person changes, then the screen starts new", () => {
    expect(screen()).toMatch(/<Jobs\b[^>]*\bkey=\{`\$\{signedIn\.userId\}\/\$\{businessId\}`\}/);
  });

  it("Given filters, then the list, the chips and the empty card all get the ones the person may use", () => {
    expect(screen()).toMatch(/const filters = allowedFilters\(businesses, businessId, picked\);/);
  });
});

describe("states", () => {
  const page: JobSearchPage = {
    items: [{} as JobSearchPage["items"][number]],
    nextCursor: null,
    totals: [],
  };
  const held = { isPending: false, data: page, offline: false };

  it("Given the tab or the app comes back to the front, then the list is read again", () => {
    const hook = list();

    expect(hook).toMatch(/useFocusEffect\(|useIsFocused\(/);
    expect(hook).toMatch(/useAppActive\(/);
    expect(hook).toMatch(/queryKey: \[\.\.\.jobsSearchKey, /);
    // Owner job's share sheet and Undo of a sent job read this key again.
    expect(jobsSearchKey).toEqual(["jobsSearch"]);
  });

  it("Given a reload that failed, then the list stays", () => {
    const state = jobsListState({ ...held, offline: true, errorCode: "service_unavailable" });

    expect(state).toBe("ready");
  });

  it.each([
    ["403", "permission_denied"],
    ["404", "not_found"],
  ])(
    "Given a reload that failed, when the answer is %s, then no job stays on screen",
    (_, errorCode) => {
      const state = jobsListState({ ...held, errorCode });

      expect(state).toBe("failed");
    },
  );
});
