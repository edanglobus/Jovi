// Spec: agent-os/specs/2026-12-26-1010-time-zone-after-trip (B706): the dates of the lines behind a
// balance follow the phone. The real part and its read run on the stand-in screen.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  backToFront,
  fakeRoutes,
  good,
  leave,
  open,
  phoneIn,
  seen,
  start,
} from "../../../test/screen.fake";
import { LedgerLines } from "./components/LedgerLines";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const Lines = () => jsx(LedgerLines, { businessId: A, techId: DANI, look: {} });

beforeEach(async () => {
  await start("2026-12-22T20:10:00.000Z");
  phoneIn("America/Chicago");
  const line = {
    id: "0193b6a0-7c00-7000-8000-0000000000e1",
    businessId: A,
    techId: DANI,
    kind: "job",
    cents: 6475,
    jobId: null,
    jobTypeName: "Lockout",
    // 12:30 AM on Dec 22 in Chicago, still Dec 21 in Denver.
    createdAt: "2026-12-22T06:30:00.000Z",
  };
  fakeRoutes({ listLedgerEntries: () => good({ items: [line], nextCursor: null }) });
});
afterEach(async () => {
  await leave();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("Given the lines behind a balance, when the phone moves to another time zone and the app comes to the front, then their dates are in the new zone", async () => {
  const page = await open(Lines);
  const before = page.text();

  phoneIn("America/Denver");
  await backToFront("app");

  expect(before).toContain("Dec 22");
  expect(page.text()).toContain("Dec 21");
});

// The stand-in draws everything again; a real page only when something in it changed.
it("Given the lines behind a balance, when the app comes to the front, then they draw again by themselves", async () => {
  await open(Lines);

  expect(seen.appListeners.size).toBe(1);
});
