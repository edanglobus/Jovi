// Spec: agent-os/specs/2027-01-02-0900-opening-the-app (B1030): with no connection Today asks again every few
// seconds, and its words must not take turns with gray rows.
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, held, leave, open, seen, settle, start } from "../../../test/screen.fake";
import { useBoards } from "./hooks/use-board";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", () => ({ useAppActive: () => true }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";

beforeEach(async () => {
  await start("2027-01-02T15:00:00.000Z");
  seen.businesses = { [A]: ["job.view_all"] };
});
afterEach(async () => {
  await leave();
  seen.offline = false;
  vi.useRealTimers();
});

describe("A board that could not be read", () => {
  it.each([
    ["no connection", true, () => bad("service_unavailable"), "offline"],
    ["a server that fails", false, () => bad("internal_error", 500), "failed"],
  ])(
    "Given %s, when it is asked again, then its words stay",
    async (_, isOffline, answer, state) => {
      seen.offline = isOffline;
      seen.api = answer;
      const page = await open(() => useBoards([A]).map(({ state }) => state));
      await vi.advanceTimersByTimeAsync(3_000);
      await settle();
      expect(page.words()).toEqual([state]);

      seen.api = () => held().route();
      void (seen.client as QueryClient).refetchQueries();
      await vi.advanceTimersByTimeAsync(0);
      await settle();
      expect(page.words()).toEqual([state]);
    },
  );
});
