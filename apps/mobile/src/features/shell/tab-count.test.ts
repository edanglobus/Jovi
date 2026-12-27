// Spec: agent-os/specs/2026-12-27-0200-phone-getting-around (B823): the number on the Jobs tab.

import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leave, open, start } from "../../../test/screen.fake";
import { AppTabBar } from "./components/AppTabBar";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());

const plain = { id: "jobs", icon: "briefcase", label: "Jobs" };

beforeEach(() => start("2026-12-27T10:00:00.000Z"));
afterEach(leave);

it.each([
  [0, plain],
  [1, { ...plain, count: { value: 1, words: "Jobs, 1 needs you" } }],
  [2, { ...plain, count: { value: 2, words: "Jobs, 2 need you" } }],
])("Given %i jobs that need the person, then only the Jobs tab says so", async (needsYou, jobs) => {
  const bar = { state: { index: 0, routes: [{ name: "today" }] }, insets: { bottom: 0 } };
  const page = await open(() =>
    jsx(AppTabBar as never, { ...bar, action: null, needsYou } as never),
  );

  const items = page.parts("TabBar")[0]?.items as { id: string; count?: unknown }[];
  expect(items.find(({ id }) => id === "jobs")).toEqual(jobs);
  expect(items.filter(({ id, count }) => id !== "jobs" && count)).toEqual([]);
});
