// Spec: agent-os/specs/2026-12-23-0038-phone-shell-v4: how the routes and lists are wired to the
// shell. Route files and screens don't load in node, so they are read from disk.
import { describe, expect, it } from "vitest";
import { offlineBar } from "./offline-bar";

// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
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
const isThere = (path: string) => fs.existsSync(new URL(path, src));

const TABS = ["today", "jobs", "money", "me"];
const tabRoute = (tab: string) => read(`app/(tabs)/${tab}.tsx`);
const tabsLayout = () => read("app/(tabs)/_layout.tsx");
const rootLayout = () => read("app/_layout.tsx");
/** Today's route renders only its screen (B352). */
const todayScreen = () => read("features/today/screens/TodayScreen.tsx");
const tabScreen = () => read("features/shell/screens/TabScreen.tsx");
/** The opening tag of `<name ...>`, up to its last prop. */
const tagOf = (code: string, name: string) => code.split(`<${name}`)[1]?.split(/>\s*\n/)[0] ?? "";
/** The root layout's line of one route. */
const routeLine = (name: string) =>
  rootLayout()
    .split("<Stack.Screen")
    .find((part) => part.includes(`name="${name}"`)) ?? "";

describe("tabs in the app", () => {
  it("Given each tab's route, then its name and path are the same as before", () => {
    const layout = tabsLayout();

    expect(TABS.filter((tab) => !isThere(`app/(tabs)/${tab}.tsx`))).toEqual([]);
    expect(layout).toMatch(/from "expo-router\/js-tabs"/);
    expect(layout).toMatch(/APP_TABS\.map\(/);
    expect(layout).toMatch(/<Tabs\.Screen[^>]*name=\{(?:tab\.)?id\}/);
  });
});

describe("new job button", () => {
  it('Given Avi may create jobs, then every tab has the "+" (the tabs\' own bar gets it, from the token at every render)', () => {
    const layout = tabsLayout();
    const hook = read("features/new-job/hooks/use-new-job-action.ts");

    expect(layout).toMatch(/tabBar=\{/);
    expect(layout).toMatch(/<AppTabBar\b/);
    expect(layout).toContain("useNewJobAction()");
    expect(hook).toContain("useSignedIn()");
    expect(hook).toContain("newJobAction(");
    expect(hook).not.toMatch(/useState|useMemo|useRef/);
  });

  it("Given Today, then the old wide New job button is gone", () => {
    const door = read("features/new-job/index.ts");

    expect(tabRoute("today")).not.toContain("NewJobButton");
    expect(door).not.toContain("NewJobButton");
    expect(isThere("features/new-job/components/NewJobButton.tsx")).toBe(false);
  });
});

describe("content and the bar", () => {
  it.each([["the jobs list", "features/search/screens/JobsList.tsx"]])(
    "Given %s, then its end has the bar's room under it",
    (_name, path) => {
      const code = read(path);

      const ends = code
        .split("contentContainerStyle=")
        .slice(1)
        .map((part) => part.slice(0, 160));

      expect(code).toContain("useTabBarRoom()");
      expect(ends).not.toEqual([]);
      expect(ends.filter((end) => !end.includes("paddingBottom: room"))).toEqual([]);
    },
  );

  it("Given the balances, then the page scrolls with the bar's room under it (`TabScreen scroll`)", () => {
    const tag = tagOf(read("features/money/screens/MoneyScreen.tsx"), "TabScreen");

    expect(tag).toContain('tab="money"');
    expect(tag).toMatch(/\bscroll\b/);
  });

  it("Given the jobs list is loading, empty, failed or offline, then its card scrolls with the bar's room under it", () => {
    const code = read("features/search/screens/JobsList.tsx");
    // One list for every state (B505): the card is what the list shows when it has no rows.
    const list = code.split("<FlatList")[1] ?? "";
    const card = read("features/search/components/ListState.tsx");

    expect(list).toMatch(/contentContainerStyle=\{\[[^\]]*paddingBottom: room/);
    expect(list).toMatch(/ListEmptyComponent=\{[^}]*<ListState\b/);
    expect(card).toContain("<StateCard");
  });

  it("Given the Me tab, then it scrolls, and Log out is above the bar at the end", () => {
    const screen = tabScreen();
    const afterScroll = screen.slice(screen.lastIndexOf("</ScrollView>")).split("\nfunction ")[0];

    expect(tagOf(tabRoute("me"), "TabScreen")).toMatch(/\bscroll\b/);
    // Log out never depends on the route passing `scroll`.
    expect(screen).toMatch(/\{scroll \|\| tab === "me" \? \(\s*<ScrollView/);
    expect(screen).toContain("useTabBarRoom()");
    expect(screen).toContain("<SignOutButton");
    expect(afterScroll).not.toContain("<SignOutButton");
  });

  it("Given an owner or a tech on Today, then the page is one scroll, with the bar's room under it (`TabScreen scroll`)", () => {
    // With no part at all it does not scroll, so "Coming soon" shows.
    expect(tagOf(todayScreen(), "TabScreen")).toContain("scroll={parts.length > 0 || isInNone}");
    expect(todayScreen()).not.toContain("<ScrollView");
  });

  it("Given Today, Jobs, Money or Me, when the phone is offline, then the offline bar shows under the title with the count of waiting updates, as before", () => {
    const screen = tabScreen();
    const bar = offlineBar({ offline: true, waiting: 2 });

    const order = ["<TabPage", "<OfflineBar", "{children"].map((part) => screen.indexOf(part));

    // Money's and Today's routes render only their screen (B381, B352).
    const screens: Record<string, string> = {
      today: todayScreen(),
      money: read("features/money/screens/MoneyScreen.tsx"),
    };
    const pageOf = (tab: string) => screens[tab] ?? tabRoute(tab);
    expect(tabRoute("money")).toContain("<MoneyScreen />");
    expect(tabRoute("today")).toContain("<TodayScreen />");
    expect(TABS.filter((tab) => !pageOf(tab).includes(`<TabScreen`))).toEqual([]);
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(bar?.count).toContain("2 waiting");
  });

  it("Given Today, then the logo is before the title and the businesses left out notice is above the offline bar", () => {
    const screen = tabScreen();
    const start = tagOf(screen, "TabPage").split("start=")[1] ?? "";

    expect(start).toMatch(/^\{\s*tab === "today" \? \(?\s*<AppLogo collapsed/);
    expect(todayScreen()).toContain("notice={<BusinessesLeftOutNotice />}");
    expect(screen.indexOf("{notice}")).toBeGreaterThan(-1);
    expect(screen.indexOf("{notice}")).toBeLessThan(screen.indexOf("<OfflineBar"));
  });

  it('Given New job was sent from Money, then "Job sent" with Undo shows above the bar on Money', () => {
    // The words and Undo themselves: new-job/sent-toast.test.ts.
    const above = tabsLayout().split("<AboveTabBar")[1]?.split("</AboveTabBar>")[0] ?? "";
    const layer = read("features/shell/components/AboveTabBar.tsx");

    expect(above).toContain("<JobSentToast");
    expect(tabRoute("today")).not.toContain("JobSentToast");
    expect(layer).toContain("useTabBarRoom()");
    expect(layer).toContain("box-none");
  });

  it('Given a job was handed back, then "Job given back" shows above the bar', () => {
    const above = tabsLayout().split("<AboveTabBar")[1]?.split("</AboveTabBar>")[0] ?? "";

    expect(above).toContain("<HandBackToast");
    expect(above).toContain("<AssignedToast");
    expect(tabRoute("today")).not.toContain("HandBackToast");
  });
});

describe("sheet and links", () => {
  it("Given the root layout, then `new-job` and `team/invite` use `fullSheetOptions`, and `delete-account` is still `modal`", () => {
    const [newJob, deleteAccount, invite] = [
      "new-job",
      "delete-account",
      "team/invite/[businessId]",
    ].map(routeLine);

    expect(newJob).toContain("options={fullSheetOptions(Platform.OS)}");
    expect(deleteAccount).toContain('presentation: "modal"');
    expect(invite).toContain("options={fullSheetOptions(Platform.OS)}");
  });

  // B436, agent-os/specs/2026-12-24-0600-phone-tech-adds-job.
  it("Given the root layout, then `add-job` is a sheet, only for someone signed in", () => {
    const layout = rootLayout();
    const signedIn = layout.indexOf('guard={screen === "tabs"}');
    const at = layout.indexOf('name="add-job"');

    expect(routeLine("add-job")).toContain("options={fullSheetOptions(Platform.OS)}");
    expect(at).toBeGreaterThan(signedIn);
    expect(at).toBeLessThan(layout.indexOf("</Stack.Protected>", signedIn));
    expect(read("app/add-job.tsx")).toContain("<AddJobScreen />");
  });

  it("Given New job opened from a calendar slot or a customer card, then the route still passes the same values", () => {
    const route = read("app/new-job.tsx");

    const values = [...route.matchAll(/(\w+)\?: string/g)].map(([, name]) => name);

    expect(values).toEqual([
      "businessId",
      "scheduledAt",
      "techId",
      "techName",
      "phone",
      "name",
      "address",
      // An unfinished job from Today (B858).
      "draftId",
    ]);
    expect(route).toContain("<NewJobScreen slot={slot} customer={customer} resume={draftId} />");
  });

  it("Given New job is a sheet on Android, then its form scrolls inside the sheet", () => {
    const form = read("features/new-job/components/NewJobForm.tsx");
    const sheet = read("../../../packages/ui/src/components/SheetPage.tsx");

    expect(form).toContain("<SheetPage");
    expect(tagOf(sheet, "ScrollView")).toContain("nestedScrollEnabled");
  });

  it("Given a push tap on an offer or a job, or an invite link, then the same route opens as before", () => {
    const layout = rootLayout();
    const [signedOut, signedIn] = ["welcome", "tabs"].map((screen) =>
      layout.indexOf(`guard={screen === "${screen}"}`),
    );
    const at = (name: string) => layout.indexOf(`name="${name}"`);

    expect(
      ["offer/[jobId]", "job/[jobId]", "join"].filter((path) => !isThere(`app/${path}.tsx`)),
    ).toEqual([]);
    expect(at("offer/[jobId]")).toBeGreaterThan(signedIn as number);
    expect(at("job/[jobId]")).toBeGreaterThan(signedIn as number);
    // Before both guards: an invite link opens signed in or out.
    expect(at("join")).toBeGreaterThan(-1);
    expect(at("join")).toBeLessThan(signedOut as number);
    expect(layout).toContain('useOfferPresses(useOpenOffer(screen === "tabs"))');
  });

  it("Given the tabs layout, then saved moves are still sent and the push token still saved while the tabs are open", () => {
    const layout = tabsLayout();

    expect(layout).toContain("useOutboxRounds();");
    expect(layout).toContain("usePushSignUp();");
  });
});
