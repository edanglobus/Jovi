// Spec: agent-os/specs/2026-12-27-2350-dashboard-and-insights ("Today on the phone"): the order of an
// owner's cards. The real board runs on the stand-in.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { A, at, board, james, job, kevins, lindas, OWNER, sarahs } from "../../../test/board.fake";
import { leave, open, seen, start } from "../../../test/screen.fake";
import { BusinessBoard } from "./components/BusinessBoard";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../do-now", () => ({ DoNowButton: () => null, nowJob: () => null }));
vi.mock("./components/BoardJobActions", () => ({ BoardJobActions: () => null }));

beforeEach(async () => {
  await start("2026-12-22T15:41:00.000Z");
  seen.businesses = { [A]: OWNER };
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

it("Given jobs at several steps, then the open steps come first, then Needs you, Your techs, Coming up, Done and Canceled", async () => {
  const day = board({
    needsYou: [
      { reason: "late", job: james, lateSince: at("09:00"), techPhone: null },
      { reason: "no_tech", job: kevins },
      { reason: "question", job: job("q1"), techName: "Dani", askedAt: at("08:30") },
    ],
    openNow: [sarahs],
    today: [lindas],
    comingUp: { jobs: [job("n1", { scheduledAt: at("10:00", "2026-12-23") })], count: 1 },
    closed: [job("e1", { status: "done" }), job("e2", { status: "canceled" })],
  });
  const read = {
    businessId: A,
    state: "ready" as const,
    board: day,
    readAt: new Date("2026-12-22T15:41:00.000Z"),
    refetch: vi.fn(),
  };

  const page = await open(() =>
    BusinessBoard({ read, name: null, jobRoute: () => null, onDoNow: vi.fn() } as never),
  );

  expect(page.parts("GroupCard").map(({ title, count }) => [title, count])).toEqual([
    ["Needs a tech", "1"],
    ["Accepted", "1 of 2 late"],
    ["On the way", "1"],
    ["Needs you", "1"],
    ["Your techs", undefined],
    ["Coming up", "1"],
    ["Done", undefined],
    ["Canceled", undefined],
  ]);
});
