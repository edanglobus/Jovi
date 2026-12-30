// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes (3): a tech's Money opens with what they
// earned this week, then their balance, then Look back. The real page runs on a fake API.
import { getOwnWeek, listLedgerEntries } from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  leave,
  never,
  open,
  seen,
  settle,
  signInAs,
  start,
} from "../../../test/screen.fake";
import MoneyRoute from "../../app/(tabs)/money";

vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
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
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../brand", async () => (await import("../../../test/screen.fake")).brand());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../invoices", async () => (await import("../../../test/screen.fake")).invoices());
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());
vi.mock("./components/LookBack", () => ({ LookBack: () => "Look back" }));
vi.mock("../business-settings", () => ({ useSettleUpWeekday: () => undefined }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const EARNED = "You earned this week";

let api: ReturnType<typeof fakeRoutes>;
const running = (earningsCents: number, jobsDone: number) => () =>
  good(
    getOwnWeek.response.schema.parse({
      timeZone: "America/Chicago",
      from: "2026-12-21",
      to: "2026-12-27",
      isRunning: true,
      through: "2026-12-22",
      earningsCents,
      jobsDone,
      before: null,
      bestDay: null,
      days: [21, 22, 23, 24, 25, 26, 27].map((day) => ({
        day: `2026-12-${day}`,
        earningsCents: 0,
        jobs: [],
      })),
    }),
  );

beforeEach(async () => {
  await start("2026-12-22T20:10:00.000Z");
  signInAs(seen.userId);
  seen.businesses = { [A]: ["balance.view_own"] };
  api = fakeRoutes({
    listBalances: () =>
      good({
        balances: [
          { techId: seen.userId, techName: "Me", balanceCents: -9_100, jobs: 1, settledAt: null },
        ],
      }),
    listLedgerEntries: () =>
      good(
        listLedgerEntries.response.schema.parse({
          items: [
            {
              id: "0193b6a0-7c00-7000-8000-0000000000e1",
              techId: seen.userId,
              jobId: "0193b6a0-7c00-7000-8000-0000000000c1",
              kind: "job",
              cents: -9_100,
              createdBy: null,
              createdAt: "2026-12-21T16:00:00.000Z",
              reason: null,
              jobTypeName: "House lockout",
              jobNumber: 1007,
              pay: {
                paidTo: "tech",
                paymentMethod: "cash",
                paidCents: 14_000,
                techShareCents: 4_900,
              },
            },
          ],
          nextCursor: null,
        }),
      ),
    getOwnWeek: running(16_450, 3),
  });
});
afterEach(async () => {
  await leave();
  signInAs(null);
  (seen.client as QueryClient).clear();
  vi.useRealTimers();
});

describe("a tech's Money", () => {
  it("Given a tech, then the page says what they earned this week, then what they owe and why, then Look back", async () => {
    const page = await open(MoneyRoute);

    const text = page.text();
    const at = [
      EARNED,
      "$164.50",
      "3 jobs",
      "You owe the business",
      "House lockout · #1007",
      "You took $140 cash, keep $49",
      "Look back",
    ].map((words) => text.indexOf(words));
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(text).not.toContain("−$91.00");
  });

  it("Given no finished job yet, then it says so with $0.00", async () => {
    api.routes.getOwnWeek = running(0, 0);

    const page = await open(MoneyRoute);

    expect(page.words()).toEqual(
      expect.arrayContaining([EARNED, "$0.00", "No finished jobs this week yet"]),
    );
  });

  it("Given two employers, then each has its own earned card with its number", async () => {
    seen.businesses = { [A]: ["balance.view_own"], [B]: ["balance.view_own"] };

    const page = await open(MoneyRoute);

    expect(page.words()).toEqual(
      expect.arrayContaining([`${EARNED} · Business 1`, `${EARNED} · Business 2`]),
    );
  });

  it("Given the week still loads, then its card is there and waits", async () => {
    api.routes.getOwnWeek = () => never();

    const page = await open(MoneyRoute);

    expect(page.words()).toContain(EARNED);
    expect(page.words()).not.toContain("$0.00");
  });

  it.each([
    ["is refused", () => bad("permission_denied", 403)],
    ["fails", () => bad("internal_error", 500)],
  ])("Given the week %s, then its card is not there and the balance still is", async (_way, no) => {
    api.routes.getOwnWeek = no;

    const page = await open(MoneyRoute);
    await settle(5_000);

    expect(page.text()).not.toContain(EARNED);
    expect(page.text()).toContain("You owe the business");
  });

  it("Given a week that was read and then no answer, then it stays and says it may be old", async () => {
    const page = await open(MoneyRoute);
    api.routes.getOwnWeek = () => bad("service_unavailable");
    void (seen.client as QueryClient).invalidateQueries();
    await settle(5_000);

    expect(page.words()).toContain("$164.50");
    expect(page.words()).not.toContain("3 jobs");
  });

  it("Given an owner, then there is no earned card and their week is not asked", async () => {
    seen.businesses = { [A]: ["balance.view_own", "balance.view_all"] };

    const page = await open(MoneyRoute);

    expect(page.text()).not.toContain(EARNED);
    expect(api.asked("getOwnWeek")).toEqual([]);
  });
});
