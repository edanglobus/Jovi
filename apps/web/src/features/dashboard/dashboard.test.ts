// Spec: agent-os/specs/2026-12-14-2300-web-dashboard (Stat cards, Lists, Business day, Live,
// States, Permissions). Page logic in plain .ts, tested in node.
import type { BusinessActions } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { balance, board, boardJob, busyBoard, minutesAgo, NOW } from "../../../test/board.fake";
import {
  businessDayText,
  cashView,
  DASHBOARD_REFRESH_MS,
  dashboardBusiness,
  dashboardState,
  dashboardStats,
  dashboardView,
  elapsedText,
  isEmptyDashboard,
  msToNextMinute,
  needsAttention,
  refreshEvery,
  seesAllBalances,
  teamJobs,
} from "./dashboard";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const OWNER = { [A]: ["job.view_all", "balance.view_all"] } as const satisfies BusinessActions;
const DISPATCHER = { [A]: ["job.view_all", "balance.view_own"] } as const satisfies BusinessActions;

const query = (overrides: Partial<Parameters<typeof dashboardState>[0]> = {}) => ({
  isPending: false,
  hasData: true,
  isEmpty: false,
  errorCode: null,
  online: true,
  ...overrides,
});

describe("dashboard stat cards", () => {
  it('Given a board with revenue 128064 cents, when the dashboard shows, then "Revenue today" reads "$1,280.64"', () => {
    const stats = dashboardStats(board({ revenueCents: 128064 }), null);

    expect(stats.revenueCents).toBe(128064);
  });

  it('Given a board with 1 job new, 1 offered, 2 taken, 1 later today and 3 closed (2 done, 1 canceled), when the dashboard shows, then "Jobs today" reads 8 with "2 done · 2 moving · 2 waiting"', () => {
    const stats = dashboardStats(busyBoard(), null);

    expect(stats.jobs).toEqual({ total: 8, done: 2, moving: 2, waiting: 2 });
  });

  it('Given two not taken jobs made 4 and 12 minutes ago, when the dashboard shows, then "Unassigned" reads 2 with "Oldest 12 min"', () => {
    const oldest = minutesAgo(12);
    const day = board({
      openNow: [
        boardJob({ status: "new", since: minutesAgo(4) }),
        boardJob({ status: "offered", since: oldest, offeredTo: 2 }),
        boardJob({ status: "accepted", since: minutesAgo(40), techName: "Marco" }),
      ],
    });

    const stats = dashboardStats(day, null);

    expect(stats.unassigned).toEqual({ count: 2, oldestSince: oldest });
    expect(elapsedText(oldest, NOW)).toBe("12 min");
  });

  it('Given no not taken job, when the dashboard shows, then "Unassigned" reads 0 with no oldest line', () => {
    const day = board({ openNow: [boardJob({ status: "arrived", techName: "Dana" })] });

    const stats = dashboardStats(day, null);

    expect(stats.unassigned).toEqual({ count: 0, oldestSince: null });
  });

  it('Given balances of -41650, -18000, +6300 and 0 cents and `balance.view_all` in the token, when the dashboard shows, then "Cash techs hold" reads "$596.50" with "From 2 techs"', () => {
    const balances = [balance(-41650), balance(-18000), balance(6300), balance(0)];

    const stats = dashboardStats(busyBoard(), balances);

    expect(stats.cash).toEqual({ cents: 59650, techs: 2 });
  });

  it('Given no balance below zero, when the dashboard shows, then "Cash techs hold" reads "$0.00" with no "From" line', () => {
    const stats = dashboardStats(busyBoard(), [balance(6300), balance(0)]);

    expect(stats.cash).toEqual({ cents: 0, techs: 0 });
  });

  it('Given a token without `balance.view_all` in the business, when the dashboard shows, then there is no "Cash techs hold" card and `/v1/balances` is not asked', () => {
    const asks = seesAllBalances(DISPATCHER, A);
    const owner = seesAllBalances(OWNER, A);
    const otherBusiness = seesAllBalances({ [B]: ["balance.view_all"], [A]: ["job.view_all"] }, A);

    const stats = dashboardStats(busyBoard(), null);

    expect(asks).toBe(false);
    expect(owner).toBe(true);
    expect(otherBusiness).toBe(false);
    expect(stats.cash).toBeNull();
  });
});

describe("dashboard lists", () => {
  it('Given not taken jobs in Open now, when the dashboard shows, then "Needs attention" lists them oldest first with the job type and "Offered to N techs · M min"', () => {
    const newest = boardJob({ status: "new", since: minutesAgo(2) });
    const oldest = boardJob({ status: "offered", since: minutesAgo(30), offeredTo: 3 });
    const middle = boardJob({ status: "offered", since: minutesAgo(9), offeredTo: 1 });
    const taken = boardJob({ status: "accepted", since: minutesAgo(60), techName: "Marco" });

    const rows = needsAttention(board({ openNow: [newest, taken, oldest, middle] }));

    expect(rows.map((job) => job.id)).toEqual([oldest.id, middle.id, newest.id]);
  });

  it('Given taken, later today and closed jobs, when "Team jobs today" shows, then it lists them in that order with job type, technician, status pill and the amount for done jobs only', () => {
    const day = busyBoard();

    const rows = teamJobs(day);

    expect(rows.map((job) => job.id)).toEqual([
      day.openNow[2]?.id,
      day.openNow[3]?.id,
      day.today[0]?.id,
      day.closed[0]?.id,
      day.closed[1]?.id,
      day.closed[2]?.id,
    ]);
  });

  it('Given minutes since a time, when a row shows, then it reads "4 min" under an hour and "1 h 5 min" after, and never below 0', () => {
    const fourMinutes = elapsedText(minutesAgo(4), NOW);
    const overAnHour = elapsedText(minutesAgo(65), NOW);
    const inTheFuture = elapsedText(minutesAgo(-3), NOW);

    expect(fourMinutes).toBe("4 min");
    expect(overAnHour).toBe("1 h 5 min");
    expect(inTheFuture).toBe("0 min");
  });
});

describe("dashboard business day", () => {
  it('Given a board with day 2026-12-15 and time zone America/Chicago, when the browser\'s own day is 2026-12-16, then the header reads "Tue, Dec 15, 2026"', () => {
    const day = board({ day: "2026-12-15", timeZone: "America/Chicago" });

    const header = businessDayText(day);

    expect(header).toBe("Tue, Dec 15, 2026");
  });
});

describe("dashboard live", () => {
  it("Given the dashboard is on screen and the tab is visible, when time passes, then the board is asked again within 5 seconds", () => {
    const every = refreshEvery({ visible: true, errorCode: null });

    expect(every).toBe(DASHBOARD_REFRESH_MS);
    expect(DASHBOARD_REFRESH_MS).toBeGreaterThan(0);
    expect(DASHBOARD_REFRESH_MS).toBeLessThanOrEqual(5000);
  });

  it("Given the tab is hidden or the person leaves the dashboard, when time passes, then the board stops asking", () => {
    const hidden = refreshEvery({ visible: false, errorCode: null });
    const lostAccess = refreshEvery({ visible: true, errorCode: "not_found" });

    expect(hidden).toBe(false);
    expect(lostAccess).toBe(false);
  });
});

describe("dashboard states", () => {
  it("Given the board is loading with nothing held, when the dashboard shows, then the loading state shows", () => {
    const state = dashboardState(query({ isPending: true, hasData: false }));

    expect(state).toBe("loading");
  });

  it('Given the board failed to load, when the dashboard shows, then "Dashboard couldn\'t load" shows with Try again, and Try again asks again', () => {
    const state = dashboardState(query({ hasData: false, errorCode: "internal" }));

    expect(state).toBe("error");
  });

  it("Given the browser is offline or the API answers `service_unavailable`, when a board was read before, then the offline banner shows above the held board", () => {
    const offline = dashboardState(query({ online: false }));
    const unavailable = dashboardState(query({ errorCode: "service_unavailable" }));

    expect(offline).toBe("offline");
    expect(unavailable).toBe("offline");
  });

  it('Given no job today and no tech holding cash, when the dashboard shows, then "No activity today" shows in place of the cards and lists', () => {
    const quiet = board({ revenueCents: 0 });

    const empty = isEmptyDashboard(quiet, [balance(0), balance(6300)]);
    const holdingCash = isEmptyDashboard(quiet, [balance(-500)]);
    const withJobs = isEmptyDashboard(busyBoard(), null);

    expect(empty).toBe(true);
    expect(holdingCash).toBe(false);
    expect(withJobs).toBe(false);
    expect(dashboardState(query({ isEmpty: empty }))).toBe("empty");
  });
});

describe("dashboard permissions", () => {
  it("Given a person with `job.view_all` in two businesses, when the dashboard opens, then it asks the board of the first business by id", () => {
    const businesses = {
      [B]: ["job.view_all"],
      "0193b6a0-7c00-7000-8000-000000000001": ["job.create"],
      [A]: ["job.view_all", "balance.view_all"],
    } satisfies BusinessActions;

    const picked = dashboardBusiness(businesses);

    expect(picked).toBe(A);
    expect(dashboardBusiness({})).toBeNull();
  });

  it("Given the board answers 403 or 404 after a board was held, when the dashboard shows, then the held board no longer shows and the error state shows", () => {
    const forbidden = dashboardState(query({ hasData: true, errorCode: "permission_denied" }));
    const notFound = dashboardState(query({ hasData: true, errorCode: "not_found" }));

    expect(forbidden).toBe("error");
    expect(notFound).toBe("error");
  });
});

describe("dashboard balances and reloads", () => {
  const view = (overrides: Partial<Parameters<typeof dashboardView>[0]> = {}) =>
    dashboardView({
      businessId: A,
      board: { isPending: false, data: board(), errorCode: null },
      cash: cashView(true, { isPending: false, data: [balance(-500)], errorCode: null }),
      online: true,
      ...overrides,
    });

  it('Given `balance.view_all` and balances still loading, when the board is empty, then the dashboard waits (loading), not "No activity today"', () => {
    const waiting = cashView(true, { isPending: true, data: undefined, errorCode: null });

    const state = view({ cash: waiting });

    expect(waiting).toEqual({ show: "loading" });
    expect(state).toBe("loading");
  });

  it('Given balances that fail to load, when the dashboard shows, then the cash card reads "Couldn\'t load" and the page is not empty', () => {
    const failed = cashView(true, { isPending: false, data: undefined, errorCode: "internal" });

    const state = view({ cash: failed });

    expect(failed).toEqual({ show: "failed", errorCode: "internal" });
    expect(state).toBe("ready");
  });

  it("Given balances were held, when a balances reload fails, then the cash card keeps the held balances", () => {
    const balances = [balance(-500)];
    const held = cashView(true, { isPending: false, data: balances, errorCode: "internal" });

    expect(held).toEqual({ show: "ready", balances });
  });

  it("Given balances answer 403 after `balance.view_all` is taken away, when the dashboard shows, then the cash card hides", () => {
    const gone = cashView(true, {
      isPending: false,
      data: [balance(-500)],
      errorCode: "permission_denied",
    });

    expect(gone).toEqual({ show: "hidden" });
    expect(cashView(false, { isPending: true, data: undefined, errorCode: null })).toEqual({
      show: "hidden",
    });
  });

  it("Given a board was held, when a reload fails with any code but 403/404 while online, then the held board shows under the stale banner", () => {
    const internal = dashboardState(query({ hasData: true, errorCode: "internal" }));
    const view500 = view({ board: { isPending: false, data: busyBoard(), errorCode: "internal" } });

    expect(internal).toBe("stale");
    expect(view500).toBe("stale");
  });

  it("Given a person with no business giving `job.view_all`, when the dashboard shows, then the no access state shows, not the error", () => {
    const state = view({
      businessId: null,
      board: { isPending: false, data: undefined, errorCode: null },
    });

    expect(state).toBe("no_access");
  });
});

describe("dashboard minute tick", () => {
  it('Given the time now, when the page waits for the next minute, then it waits to the start of the next minute so "M min" counts move', () => {
    const at = (iso: string) => msToNextMinute(new Date(iso));

    expect(at("2026-12-15T15:04:00.000Z")).toBe(60_000);
    expect(at("2026-12-15T15:04:59.500Z")).toBe(500);
    expect(at("2026-12-15T15:04:20.000Z")).toBe(40_000);
  });
});
