// Spec: agent-os/specs/2026-12-27-0200-phone-getting-around (B823): the number on the Jobs tab.

import { environmentManager, type QueryClient } from "@tanstack/react-query";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { bad, fakeRoutes, good, leave, open, seen, settle, start } from "../../../test/screen.fake";
import { useNeedsYouCount } from "./hooks/use-needs-you-count";
import { jobsSearchKey } from "./jobs-read";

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
// With a second over, for the read itself.
const MINUTE = 61_000;
const table = (needsYouJobs: number) => good({ items: [], nextCursor: null, needsYouJobs });

/** What the tabs give their bar. */
const Bar = () => jsx("Text" as never, { children: useNeedsYouCount() });

async function appIs(state: "active" | "background") {
  seen.appState = state;
  for (const listener of seen.appListeners) listener(state);
  await settle();
}

let api: ReturnType<typeof fakeRoutes>;
const asks = () => api.asked("searchJobsTable").length;
async function openBar() {
  const page = await open(() => jsx(Bar, {}));
  return () => page.parts("Text")[0]?.children;
}

beforeEach(async () => {
  // Else a query never asks again by itself.
  environmentManager.setIsServer(() => false);
  await start("2026-12-27T10:00:00.000Z");
  seen.businesses = { [A]: ["job.view_all"] };
  api = fakeRoutes({ searchJobsTable: () => table(2) });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

it("Given 2 jobs under Needs you, then the number is 2, from the same ask as its chip", async () => {
  const jobs = await openBar();

  expect(jobs()).toBe(2);
  expect(api.asked("searchJobsTable")[0]?.body).toEqual({
    businessId: A,
    limit: 1,
    withUnpaid: true,
  });
});

it.each([
  ["none", () => table(0)],
  ["a failed first read", () => bad("internal_error", 500)],
  ["a refusal", () => bad("permission_denied", 403)],
])("Given %s, then there is no number", async (_, answer) => {
  api.routes.searchJobsTable = answer;

  expect((await openBar())()).toBe(0);
});

it("Given 2, when a later read is refused, then the number goes; when it only fails, it stays", async () => {
  const jobs = await openBar();
  api.routes.searchJobsTable = () => bad("internal_error", 500);
  await settle(MINUTE);
  const failed = jobs();
  api.routes.searchJobsTable = () => bad("not_found", 404);
  await settle(MINUTE);

  expect(failed).toBe(2);
  expect(jobs()).toBe(0);
});

it.each([
  ["a tech who sees only their own jobs", { [A]: ["job.accept", "job.update_status"] }],
  ["someone in no business", {}],
])("Given %s, then nothing is asked and there is no number", async (_, businesses) => {
  seen.businesses = businesses as Record<string, string[]>;

  const jobs = await openBar();

  expect(jobs()).toBe(0);
  expect(asks()).toBe(0);
});

it("Given a job changed, then the number is asked with the Jobs list", async () => {
  const jobs = await openBar();
  api.routes.searchJobsTable = () => table(1);

  await (seen.client as QueryClient).invalidateQueries({ queryKey: jobsSearchKey });
  await settle();

  expect(jobs()).toBe(1);
});

it("Given the app in the back, then the number is not asked, and at once after", async () => {
  await openBar();
  await settle(MINUTE);
  const front = asks();

  await appIs("background");
  await settle(4 * MINUTE);
  await appIs("active");

  expect(front).toBe(2);
  expect(asks()).toBe(3);
});
