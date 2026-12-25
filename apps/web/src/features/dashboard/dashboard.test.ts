// Spec: agent-os/specs/2026-12-14-2300-web-dashboard (Live, States, Permissions). Page logic in plain
// .ts, tested in node. What the page shows (2026-12-22-2001-web-today-v4): today-page.dom.test.tsx.
import type { BusinessActions } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { board, minutesAgo, NOW } from "../../../test/board.fake";
import {
  DASHBOARD_REFRESH_MS,
  dashboardBusiness,
  dashboardState,
  elapsedText,
  isEmptyDashboard,
  msToNextMinute,
  refreshEvery,
} from "./dashboard";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";

const query = (overrides: Partial<Parameters<typeof dashboardState>[0]> = {}) => ({
  isPending: false,
  hasData: true,
  isEmpty: false,
  errorCode: null,
  online: true,
  ...overrides,
});

describe("dashboard waiting time", () => {
  it('Given minutes since a time, when a row shows, then it reads "4 min" under an hour and "1 h 5 min" after, and never below 0', () => {
    const fourMinutes = elapsedText(minutesAgo(4), NOW);
    const overAnHour = elapsedText(minutesAgo(65), NOW);
    const inTheFuture = elapsedText(minutesAgo(-3), NOW);

    expect(fourMinutes).toBe("4 min");
    expect(overAnHour).toBe("1 h 5 min");
    expect(inTheFuture).toBe("0 min");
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

  it('Given the board failed to load, when the dashboard shows, then "Today couldn\'t load" shows with Try again, and Try again asks again', () => {
    const state = dashboardState(query({ hasData: false, errorCode: "internal" }));

    expect(state).toBe("error");
  });

  it("Given the browser is offline or the API answers `service_unavailable`, when a board was read before, then the offline banner shows above the held board", () => {
    const offline = dashboardState(query({ online: false }));
    const unavailable = dashboardState(query({ errorCode: "service_unavailable" }));

    expect(offline).toBe("offline");
    expect(unavailable).toBe("offline");
  });
});

// Spec: agent-os/specs/2026-12-24-0935-unpaid-needs-you (B590)
describe("dashboard with an unpaid invoice", () => {
  it("Given a day with no jobs and a waiting invoice, then the board is not empty", () => {
    const quiet = isEmptyDashboard(board());
    const waiting = isEmptyDashboard(board({ unpaid: { invoices: 1, totalCents: 0 } }));

    expect(quiet).toBe(true);
    expect(waiting).toBe(false);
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
    const noBusiness = dashboardState(query({ hasData: true, errorCode: "no_business" }));

    expect(forbidden).toBe("error");
    expect(noBusiness).toBe("error");
    expect(notFound).toBe("error");
  });
});

describe("dashboard reloads", () => {
  it("Given a board was held, when a reload fails with any code but 403/404 while online, then the held board shows under the stale banner", () => {
    const internal = dashboardState(query({ hasData: true, errorCode: "internal" }));

    expect(internal).toBe("stale");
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
