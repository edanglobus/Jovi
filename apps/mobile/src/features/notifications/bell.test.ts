// Spec: agent-os/specs/2026-12-27-0200-phone-getting-around (B823): the bell on Today.

import { environmentManager } from "@tanstack/react-query";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  leave,
  open,
  type Page,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { NotificationsBell } from "./components/NotificationsBell";

vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());

// With a second over, for the read itself.
const MINUTE = 61_000;
const notices = (unread: number, read = 1) =>
  good({
    items: Array.from({ length: unread + read }, (_, n) => ({
      id: String(n),
      readAt: n < unread ? null : "2026-12-27T08:00:00.000Z",
    })),
    nextCursor: null,
  });
const bell = (page: Page) => ({
  read: page.parts("IconButton")[0]?.accessibilityLabel,
  number: page.parts("CountBadge")[0]?.count,
});

async function appIs(state: "active" | "background") {
  seen.appState = state;
  for (const listener of seen.appListeners) listener(state);
  await settle();
}

let api: ReturnType<typeof fakeRoutes>;
const asks = () => api.asked("listNotifications").length;
const openBell = () => open(() => jsx(NotificationsBell, {}));

beforeEach(async () => {
  // Else a query never asks again by itself.
  environmentManager.setIsServer(() => false);
  await start("2026-12-27T10:00:00.000Z");
  api = fakeRoutes({ listNotifications: () => notices(4) });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

it('Given 4 unread notices, then the bell has a 4 and is read as "Notifications, 4 new", and a press opens Notifications', async () => {
  const page = await openBell();

  expect(bell(page)).toEqual({ read: "Notifications, 4 new", number: 4 });
  await page.press("Notifications, 4 new");
  expect(seen.router.push).toHaveBeenCalledWith("/notifications");
});

it.each([
  ["every notice is read", () => notices(0, 3)],
  ["there is none", () => notices(0, 0)],
  ["the read failed", () => bad("internal_error", 500)],
  ["the read is refused", () => bad("permission_denied", 403)],
])("Given %s, then the bell has no number", async (_, answer) => {
  api.routes.listNotifications = answer;

  expect(bell(await openBell())).toEqual({ read: "Notifications", number: undefined });
});

it("Given 4 unread, when the next read is refused, then the number goes", async () => {
  const page = await openBell();
  api.routes.listNotifications = () => bad("permission_denied", 403);

  await settle(MINUTE);

  expect(bell(page).number).toBeUndefined();
});

it("Given Today shows, then the bell is asked each minute; behind another page or with the app in the back it is not, and at once after", async () => {
  await openBell();
  const first = asks();
  await settle(MINUTE);
  const minute = asks();
  seen.focused = false;
  await settle();
  await settle(3 * MINUTE);
  const behind = asks();
  seen.focused = true;
  await settle();
  const again = asks();
  await appIs("background");
  await settle(3 * MINUTE);
  await appIs("active");

  expect([first, minute, behind, again]).toEqual([1, 2, 2, 3]);
  expect(asks()).toBe(4);
});

it("Given nobody is signed in, then there is no bell and nothing is asked", async () => {
  seen.signedIn = false;

  const page = await openBell();

  expect(page.has("IconButton")).toBe(false);
  expect(asks()).toBe(0);
});
