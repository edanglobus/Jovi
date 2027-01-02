// Spec: agent-os/specs/2026-12-27-0200-phone-getting-around (B822): the Jobs tab of someone in no business.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leave, open, seen, start } from "../../../test/screen.fake";
import JobsTab from "../../app/(tabs)/jobs";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../appearance", () => ({ useIsNewLook: () => true }));
vi.mock("../calendar", () => ({ CalendarButton: () => null, calendarRoute: "/calendar" }));
vi.mock("../search", () => ({
  ChooseButton: () => null,
  JobsList: () => (seen.signedIn ? "The jobs" : null),
}));
vi.mock("../team", () => vi.importActual<object>("../team/components/JoinTeamCard"));

beforeEach(() => start("2026-12-22T15:00:00.000Z"));
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

it('Given someone in no business, when Jobs opens, then it shows Join a team, and "Paste an invite link" opens the page for it', async () => {
  seen.businesses = {};
  const page = await open(JobsTab);
  const words = page.words();

  await page.press("Paste an invite link");

  expect(words).toContain("Join a team");
  expect(words).not.toContain("The jobs");
  expect(seen.router.push).toHaveBeenCalledWith("/join?paste=1");
});

it("Given someone in a business, then Jobs shows its list", async () => {
  seen.businesses = { "0193b6a0-7c00-7000-8000-00000000000a": ["job.accept"] };

  const page = await open(JobsTab);

  expect(page.words()).toEqual(["The jobs"]);
});

it("Given nobody is signed in, then Jobs shows nothing", async () => {
  seen.signedIn = false;

  const page = await open(JobsTab);

  expect(page.words()).toEqual([]);
});
