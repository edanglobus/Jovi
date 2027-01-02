// Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B997): the More page itself. Its rows: more-rows.test.ts.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leave, open, seen, start } from "../../../test/screen.fake";
import { moreRows } from "./more-rows";
import { MoreScreen } from "./screens/MoreScreen";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../shell", async () => ({
  ...(await vi.importActual<object>("../shell/tabs")),
  OverPageSheet: ({ children }: { children: unknown }) => children,
  backOr: () => undefined,
}));
vi.mock("./hooks/use-more-list", () => ({
  useMoreList: () => ({
    name: "Noa Levi",
    business: "Bright Home",
    groups: moreRows({
      toCollect: "$1,240 to collect",
      customers: { count: "214" },
      team: null,
      insights: null,
      schedule: null,
      history: null,
    }),
  }),
}));

beforeEach(() => start("2026-12-24T15:00:00.000Z"));
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

it("Given More, then who is logged in stands first, then Money, and Settings and Help are the last", async () => {
  const more = await open(MoreScreen);

  expect(more.parts("PersonCard")).toMatchObject([{ name: "Noa Levi", line: "Bright Home" }]);
  expect(more.parts("ListRow").map(({ title, value }) => [title, value])).toEqual([
    ["Money", "$1,240 to collect"],
    ["Customers", "214"],
  ]);
  expect(more.words().slice(-2)).toEqual(["Settings", "Help"]);
});

it("Given a page over the bar is pressed, then the list closes on it; any other page takes the list's place, so Back leads to the page under it", async () => {
  const more = await open(MoreScreen);

  await more.press("Money");
  await more.press("Settings");
  expect(seen.router.dismissTo.mock.calls).toEqual([["/money"], ["/me"]]);
  await more.press("Customers");
  await more.press("Help");
  expect(seen.router.replace.mock.calls).toEqual([["/customers"], ["/help"]]);
});
