// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B924, B925): the next step pressed or swiped in a list of Today.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  held,
  leave,
  open,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { A, scheduled, TECH } from "../../../test/today.fake";
import { useJobMoves } from "./hooks/use-job-moves";

const phone = vi.hoisted(() => ({ location: "undetermined" }));

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
// No session in the store: a refused call is not sent again with a new token (offer-press.test.ts).
vi.mock("../auth", async () => ({
  ...(await (await import("../../../test/screen.fake")).auth()),
  refreshSession: async () => null,
  sessionStore: { state: () => ({ status: "loading" }), subscribe: () => () => undefined },
}));
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../my-schedule", () => ({
  scheduleKey: ["mySchedule"],
  showMovedRow: async () => undefined,
}));
vi.mock("./hooks/phone-location", () => ({
  phoneLocation: { status: async () => phone.location, ask: async () => "denied" },
}));
vi.mock("./hooks/use-close-outbox", () => ({
  sendRound: () => undefined,
  useCloseOutbox: () => undefined,
}));
const job = scheduled("c1", "10:30");
const NOW = new Date("2026-12-22T15:41:00.000Z");
const move = { businessId: A, jobId: job.id, to: "on_the_way" as const, address: job.address };

let routes: ReturnType<typeof fakeRoutes>;
async function openMoves() {
  const now: { moves?: ReturnType<typeof useJobMoves> } = {};
  const page = await open(() => {
    now.moves = useJobMoves();
    // In a list, as on Today: the stand-in reads a key only there.
    return [now.moves.view];
  });
  const press = async (one: Parameters<ReturnType<typeof useJobMoves>["move"]>[0]) => {
    now.moves?.move(one);
    await settle();
  };
  return { page, press, movingId: () => now.moves?.movingId };
}

beforeEach(async () => {
  await start(NOW.toISOString());
  phone.location = "unavailable";
  seen.businesses = { [A]: TECH };
  routes = fakeRoutes({ moveJobStatus: () => good({ job: { ...job, status: "on_the_way" } }) });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("the next step in a list", () => {
  it("Given On my way, then the job moves once and the question which map app shows", async () => {
    const { press } = await openMoves();
    await press(move);
    expect(routes.asked("moveJobStatus")).toHaveLength(1);
    expect(seen.actionSheet).toHaveBeenCalledTimes(1);
  });

  it("Given two presses before the first answer, then one move; right after it a fast press is the same double press, and later the next one goes", async () => {
    const answer = held();
    routes.routes.moveJobStatus = answer.route;
    const { press, movingId } = await openMoves();
    await press(move);
    await press(move);
    expect(routes.asked("moveJobStatus")).toHaveLength(1);
    expect(movingId()).toBe(job.id);
    answer.answer(good({ job: { ...job, status: "on_the_way" } }));
    await settle();
    expect(movingId()).toBeNull();
    await press({ ...move, to: "arrived" as never });
    expect(routes.asked("moveJobStatus")).toHaveLength(1);
    vi.setSystemTime(Date.now() + 700);
    await press({ ...move, to: "arrived" as never });
    expect(routes.asked("moveJobStatus")).toHaveLength(2);
  });

  it("Given the location was never asked, then its page shows first, and Not now still moves", async () => {
    phone.location = "undetermined";
    const { page, press } = await openMoves();
    await press(move);
    expect(routes.asked("moveJobStatus")).toHaveLength(0);
    await page.press("Not now");
    expect(routes.asked("moveJobStatus")).toHaveLength(1);
  });

  it("Given the API says no, then a sentence says so and nothing opens", async () => {
    routes.routes.moveJobStatus = () => bad("invalid_transition", 409);
    const { page, press } = await openMoves();
    await press(move);
    expect(page.words()).toHaveLength(1);
    expect(seen.actionSheet).not.toHaveBeenCalled();
  });

  it("Given the API says no, then a press right after it tries again", async () => {
    routes.routes.moveJobStatus = () => bad("invalid_transition", 409);
    const { press } = await openMoves();
    await press(move);
    await press(move);
    expect(routes.asked("moveJobStatus")).toHaveLength(2);
  });

  it("Given Close the job, then the page that asks how they paid opens, and nothing is sent", async () => {
    const { press } = await openMoves();
    await press({ ...move, to: "close" as never });
    expect(seen.router.push).toHaveBeenCalledWith(
      expect.objectContaining({ params: expect.objectContaining({ jobId: job.id }) }),
    );
    expect(routes.asked("moveJobStatus")).toHaveLength(0);
  });

  it("Given a customer with no address here, then no map opens", async () => {
    const { press } = await openMoves();
    await press({ ...move, address: null });
    expect(routes.asked("moveJobStatus")).toHaveLength(1);
    expect(seen.actionSheet).not.toHaveBeenCalled();
  });
});
