// Spec: agent-os/specs/2027-01-02-0900-opening-the-app (B1030): the opening page over the app.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, seen, settle, start } from "../../../test/screen.fake";
import { Opening } from "./components/Opening";

const phone = vi.hoisted(() => ({ isRead: true, isDayReady: false }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("../auth", () => ({ useShellScreen: () => (seen.signedIn ? "tabs" : "welcome") }));
vi.mock("./use-opening-copy", () => ({ useOpeningCopy: () => phone.isRead }));
vi.mock("./ready", () => ({ useIsDayReady: () => phone.isDayReady }));
vi.mock("./components/OpeningPage", () => ({
  OpeningPage: ({ isLeaving }: { isLeaving: boolean }) =>
    isLeaving ? "Blue page leaves" : "Blue page",
}));

/** The app at its start, on this path, with Today behind it. */
async function startApp(path: string) {
  const page = await open(() => jsx(Opening, { path, children: "The app" }));
  const wait = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    await settle();
  };
  return { words: () => page.words(), wait };
}

beforeEach(async () => {
  await start("2027-01-02T15:00:00.000Z");
  seen.signedIn = true;
  phone.isRead = true;
  phone.isDayReady = false;
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("The opening page", () => {
  it("Given the day is not there yet, then it stays over the app that loads under it, and leaves once the day is", async () => {
    const app = await startApp("/today");
    await app.wait(1_500);
    expect(app.words()).toEqual(["The app", "Blue page"]);

    phone.isDayReady = true;
    await app.wait(0);
    expect(app.words()).toEqual(["The app", "Blue page leaves"]);
    await app.wait(300);
    expect(app.words()).toEqual(["The app"]);
  });

  it("Given a server that doesn't answer, then it leaves after 3 seconds", async () => {
    const app = await startApp("/today");
    await app.wait(2_900);
    expect(app.words()).toContain("Blue page");
    await app.wait(100);
    await app.wait(300);
    expect(app.words()).toEqual(["The app"]);
  });

  it("Given a notice opened the app on a job, or nobody is logged in, then it doesn't wait", async () => {
    const job = await startApp("/job/1");
    await job.wait(300);
    expect(job.words()).toEqual(["The app"]);
    await leave();

    seen.signedIn = false;
    const welcome = await startApp("/welcome");
    expect(welcome.words()).toEqual(["The app"]);
  });

  it("Given the saved day is still being read, then the app waits for it, so gray boxes never flash", async () => {
    phone.isRead = false;
    expect((await startApp("/today")).words()).toEqual(["Blue page"]);
  });
});
