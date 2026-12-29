// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Empty, first day and error pages on the phone" (B937).
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, seen, start } from "../../../test/screen.fake";
import { NotLoaded } from "./components/NotLoaded";
import { ReadNote } from "./components/ReadNote";
import { NotFoundScreen } from "./screens/NotFoundScreen";

const look = vi.hoisted(() => ({ isNew: true, screen: "tabs" }));
vi.mock("../appearance", () => ({ useIsNewLook: () => look.isNew }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => ({
  ...(await (await import("../../../test/screen.fake")).expoRouter()),
  Unmatched: () => "Unmatched Route",
}));
vi.mock("../auth", () => ({ useShellScreen: () => look.screen }));
vi.mock("../brand", async () => ({
  ...(await import("../../../test/screen.fake")).brand(),
  LostDoors: () => null,
}));
vi.mock("./components/BackPage", async () => ({
  BackPage: (await (await import("../../../test/screen.fake")).shell()).BackPage,
}));

beforeEach(async () => {
  await start("2026-12-28T16:00:00.000Z");
  look.isNew = true;
  look.screen = "tabs";
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("a page that didn't load", () => {
  it("Given Money, then it is on us, nothing is lost, and Help, Try again and the other tabs are there", async () => {
    const onRetry = vi.fn();
    const page = await open(() => jsx(NotLoaded, { what: "Money", tab: "money", onRetry }));

    expect(page.parts("ThingCard")).toMatchObject([
      {
        thing: "works",
        title: "This one is on us",
        body: "Money didn't load. Your jobs and amounts are saved.",
      },
    ]);
    await page.press("Try again");
    expect(onRetry).toHaveBeenCalledOnce();
    await page.press("Tell us");
    expect(seen.router.push).toHaveBeenLastCalledWith("/help");
    expect(page.rows().map(({ title }) => title)).toEqual(["Today", "Jobs"]);
    await page.press("Jobs");
    expect(seen.router.navigate).toHaveBeenLastCalledWith("/jobs");
  });

  it("Given a page over the tabs, then only the card is there", async () => {
    const page = await open(() => jsx(NotLoaded, { what: "This page", onRetry: vi.fn() }));
    expect(page.rows()).toEqual([]);
  });
});

describe("a part that didn't load", () => {
  const retry = { label: "Try again", onPress: () => undefined };

  it("Given the new look, then a white card says it out loud, with Try again; while it reads it is a line", async () => {
    const page = await open(() => jsx(ReadNote, { text: "No connection", line: "Later.", retry }));
    expect(page.parts("ProblemCard")).toMatchObject([
      { title: "No connection", body: "Later.", isAnnounced: true },
    ]);
    expect(page.canPress("Try again")).toBe(true);
    await leave();

    const loading = await open(() => jsx(ReadNote, { text: "Loading" }));
    expect(loading.parts("ProblemCard")).toEqual([]);
    expect(loading.words()).toEqual(["Loading"]);
  });
});

const Lost = () => jsx(NotFoundScreen, { mayFind: true });

describe("a whole page that didn't load", () => {
  const retry = { label: "Try again", onPress: () => undefined };
  const props = { text: "Couldn't load", isPage: true, retry };

  it("Given it is on us, then the picture says so; with no connection it is a line", async () => {
    const page = await open(() => jsx(ReadNote, { ...props, isError: true }));
    expect(page.parts("ThingCard")).toMatchObject([
      { title: "This one is on us", isAnnounced: true },
    ]);
    await leave();
    const offline = await open(() => jsx(ReadNote, props));
    expect(offline.parts("ThingCard")).toEqual([]);
  });

  it("Given the new look is off, then it is the line of before", async () => {
    look.isNew = false;
    const page = await open(() => jsx(ReadNote, { ...props, isError: true }));
    expect(page.words()).toContain("Couldn't load");
    expect(page.parts("ThingCard")).toEqual([]);
  });
});

describe("an address with no page", () => {
  it("Given it is opened signed in, then it says nobody lives there, with Go to Today and Find", async () => {
    const page = await open(Lost);
    expect(page.words()).toContain("Nobody lives at this address");
    await page.press("Find a job or a customer");
    expect(seen.router.replace).toHaveBeenLastCalledWith("/find");
    await page.press("Go to Today");
    expect(seen.router.replace).toHaveBeenLastCalledWith("/");
  });

  it("Given a person who sees no jobs or customers, then there is no way to Find", async () => {
    const page = await open(() => jsx(NotFoundScreen, { mayFind: false }));
    expect(page.canPress("Find a job or a customer")).toBe(false);
  });

  it("Given nobody is signed in, then it leads to the start only", async () => {
    look.screen = "welcome";
    const page = await open(Lost);
    expect(page.canPress("Find a job or a customer")).toBe(false);
    expect(page.canPress("Go to the start")).toBe(true);
  });

  it("Given the new look is off, then it is the page of before", async () => {
    look.isNew = false;
    expect((await open(Lost)).words()).toEqual(["Unmatched Route"]);
  });
});
