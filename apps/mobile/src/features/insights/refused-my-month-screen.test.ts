// Spec: agent-os/specs/2026-12-26-1915-phone-refusal-leftovers (B743): My month drops the settle-up day when the
// API refuses the months list. The real routes, screens and hooks run on a fake API.
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { getOwnMonth, listBalances, listHistoryMonths } from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  leave,
  open,
  type Page,
  seen,
  settle,
  signInAs,
  start,
} from "../../../test/screen.fake";
import HistoryRoute from "../../app/history";
import MyMonthRoute from "../../app/my-month";
import { december } from "./fake-own-pay";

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
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  ...(await vi.importActual<object>("../shell/hooks/use-business-name")),
  shareDeviceNow: () => ({}),
}));
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());

const NOW = "2026-12-22T20:10:00.000Z";
const A = "0193b6a0-7c00-7000-8000-00000000000a";
const refuse = () => bad("permission_denied", 403);
const offline = () => bad("service_unavailable");

/** Throws when the API could not send it. */
const months = () =>
  good(
    listHistoryMonths.response.schema.parse({
      timeZone: "America/Chicago",
      scope: "own",
      years: [],
      months: [],
      settleUp: { weekday: 5, nextOn: "2026-12-25" },
    }),
  );
const myBalance = () =>
  good(
    listBalances.response.schema.parse({
      balances: [
        { techId: seen.userId, techName: "Me", balanceCents: -31_000, jobs: 2, settledAt: null },
      ],
    }),
  );

let api: ReturnType<typeof fakeRoutes>;

beforeEach(async () => {
  await start(NOW);
  signInAs(seen.userId);
  seen.businesses = { [A]: ["balance.view_own"] };
  api = fakeRoutes({
    getOwnMonth: () => good(getOwnMonth.response.schema.parse(december())),
    listBalances: myBalance,
    listHistoryMonths: months,
    listMyBusinesses: () => good({ businesses: [] }),
  });
});
afterEach(async () => {
  await leave();
  signInAs(null);
  (seen.client as QueryClient).clear();
  vi.useRealTimers();
});

const PAY = "$2,179";
const FRIDAY = "Friday, December 25";
const openMyMonth = () => open(MyMonthRoute);

/** The settle-up day on the To settle row; undefined when the row has none. */
function settleUpDay(page: Page) {
  const row = page.row("You owe $310.00");
  if (!row) throw new Error(`no To settle row: ${page.text()}`);
  return (row.date as { title: string } | undefined)?.title;
}

/** My month's own reads try twice, a second apart. */
async function readAgain() {
  void (seen.client as QueryClient).invalidateQueries();
  await settle(2_000);
}

describe("My month's settle-up day", () => {
  it("Given My month with a settle-up day, when `historyMonths` is refused and the next read has no network, then the day is gone and the month's pay stays", async () => {
    const page = await openMyMonth();
    const before = settleUpDay(page);

    api.routes.listHistoryMonths = refuse;
    await readAgain();
    const refused = settleUpDay(page);
    seen.offline = true;
    for (const id of Object.keys(api.routes)) api.routes[id] = offline;
    await readAgain();

    expect(before).toBe(FRIDAY);
    expect(refused).toBeUndefined();
    expect(settleUpDay(page)).toBeUndefined();
    expect(page.text()).toContain(PAY);
  });

  // My month keeps no pay once it is left, so here only the settle-up day gets no answer.
  it("Given a refused months list in History, when My month opens with no network for the settle-up day, then it opens with no settle-up day and does not crash", async () => {
    const before = settleUpDay(await openMyMonth());
    await leave();
    const history = await open(HistoryRoute);
    api.routes.listHistoryMonths = refuse;
    await readAgain();
    const refused = history.text();
    await leave();

    api.routes.listHistoryMonths = offline;
    const again = await openMyMonth();

    expect(before).toBe(FRIDAY);
    expect(refused).toContain("You no longer have access to this business.");
    expect(settleUpDay(again)).toBeUndefined();
    expect(again.text()).toContain(PAY);
  });
});
