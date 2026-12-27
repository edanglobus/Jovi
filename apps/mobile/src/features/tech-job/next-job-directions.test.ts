// Spec: agent-os/specs/2026-12-26-1930-job-page-actions (B787), "Pick a map app, phone": the map question after On my way on Today.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeRoutes, good, leave, open, seen, settle, start } from "../../../test/screen.fake";
import { NextJob } from "./components/NextJobCard";
import { A, schedule, scheduled, TECH, workOf } from "./fake-today";
import { techToday } from "./tech-today";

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
// Never asked on this phone: the app's own question comes first, over the page.
vi.mock("./hooks/phone-location", () => ({
  phoneLocation: { status: async () => phone.location, ask: async () => "denied" },
}));
vi.mock("./hooks/use-close-outbox", () => ({
  sendRound: () => undefined,
  useCloseOutbox: () => undefined,
}));
vi.mock("./close-outbox", async (original) => ({
  ...(await original<object>()),
  moveOrSave: async () => ({ kind: "moved" }),
}));

const sent = scheduled("c1", "10:30");
const NOW = new Date("2026-12-22T15:41:00.000Z");

async function openNext(works = new Map()) {
  fakeRoutes({ moveJobStatus: () => good({ job: { ...sent, status: "on_the_way" } }) });
  const day = techToday({
    now: NOW,
    schedule: schedule([sent]),
    earlier: [],
    saved: [],
    works,
    businesses: { [A]: TECH } as never,
  });
  const props = { day, problem: null, refetch: () => undefined };
  return open(() => jsx(NextJob, props as unknown as Parameters<typeof NextJob>[0]));
}

beforeEach(async () => {
  await start(NOW.toISOString());
  phone.location = "undetermined";
  seen.businesses = { [A]: TECH };
  seen.names = [{ id: A, name: "Key Pro", locationOn: true }];
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("On my way on Today", () => {
  it("Given On my way on Today with the location question just closed, then the map question waits until it is gone", async () => {
    const page = await openNext();
    await page.press("On my way");
    const cover = page.parts("Modal")[0] as { onDismiss(): void };

    await page.press("Don't share");
    const whileClosing = seen.actionSheet.mock.calls.length;
    cover.onDismiss();
    await settle();

    expect(whileClosing).toBe(0);
    expect(seen.actionSheet.mock.calls.map(([ask]) => ask)).toEqual([
      expect.objectContaining({ title: sent.address }),
    ]);
  });

  // Spec: agent-os/specs/2026-12-26-2300-location-per-tech (B804)
  it("Given a customer who gets an email, then the card says so over On my way; else nothing", async () => {
    const HINT = "On my way emails the customer that you're coming.";
    const work = workOf(sent, "Kevin Brooks");
    const told = await openNext(new Map([[sent.id, { ...work, willTellCustomer: true }]]));
    const said = told.words().includes(HINT);
    await leave();
    const untold = await openNext(new Map([[sent.id, work]]));

    expect([said, untold.words().includes(HINT)]).toEqual([true, false]);
  });

  it("Given no location question, then the map question shows at once", async () => {
    phone.location = "unavailable";
    const page = await openNext();

    await page.press("On my way");

    expect(seen.actionSheet).toHaveBeenCalledTimes(1);
  });
});
