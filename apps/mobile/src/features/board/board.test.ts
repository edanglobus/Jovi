import type { Board, BoardJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import {
  assignLabel,
  BOARD_REFRESH_MS,
  boardBusinesses,
  boardSections,
  boardState,
  elapsed,
  elapsedText,
  inProgressDetail,
  isEmptyBoard,
  refreshEvery,
  unavailableIdsOf,
  unavailableRefreshEvery,
} from "./board";
import { jobActions } from "./cancel";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const C = "0193b6a0-7c00-7000-8000-00000000000c";

const job = (id: string, status: BoardJob["status"]): BoardJob => ({
  id: `0193b6a0-7c00-7000-8000-0000000000${id}`,
  number: 1001,
  customerName: null,
  status,
  urgent: false,
  scheduledAt: null,
  jobType: { name: "Car lockout", icon: "car" },
  techId: status === "new" || status === "offered" ? null : "0193b6a0-7c00-7000-8000-0000000000a1",
  techName: status === "new" || status === "offered" ? null : "Ann",
  since: "2026-12-14T15:00:00.000Z",
  offeredTo: status === "offered" ? 3 : 0,
  amountCents: status === "done" ? 18000 : null,
});

const board = (parts: Partial<Board> = {}): Board => ({
  timeZone: "America/New_York",
  day: "2026-12-14",
  openNow: [],
  today: [],
  closed: [],
  revenueCents: 0,
  needsYou: [],
  needsYouCount: 0,
  techs: [],
  totals: { jobs: 0, done: 0, inProgress: 0, bookedCents: 0, techsOweCents: null },
  settleUpOn: "2026-12-18",
  ...parts,
});

// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it (B377)
describe("assignLabel", () => {
  it("Given two open jobs of one type on Today, then a screen reader hears their Assign buttons apart", () => {
    const jobs = [job("01", "new"), { ...job("02", "new"), number: 1002 }];

    expect(jobs.map(assignLabel)).toEqual(["Assign #1001 Car lockout", "Assign #1002 Car lockout"]);
  });
});

describe("boardBusinesses", () => {
  it("given a person who sees every job in some businesses, when the board is picked, then those businesses show, sorted", () => {
    expect(
      boardBusinesses({
        [C]: ["job.view_all", "job.create"],
        [A]: ["job.view_all"],
        [B]: ["job.accept", "job.update_status"],
      }),
    ).toEqual([A, C]);
  });

  it("given a tech only, when the board is picked, then there is none", () => {
    expect(boardBusinesses({ [B]: ["job.accept"] })).toEqual([]);
  });
});

describe("boardSections", () => {
  it("given open jobs, when the board is split, then jobs no tech took need you and taken ones are in progress, in the API's order", () => {
    const sections = boardSections(
      board({
        openNow: [
          job("c1", "new"),
          job("c2", "accepted"),
          job("c3", "offered"),
          job("c4", "arrived"),
        ],
        today: [job("c5", "new")],
        closed: [job("c6", "done"), job("c7", "canceled")],
      }),
    );
    expect(sections.needsYou.map((j) => j.id.slice(-2))).toEqual(["c1", "c3"]);
    expect(sections.inProgress.map((j) => j.id.slice(-2))).toEqual(["c2", "c4"]);
    expect(sections.later.map((j) => j.id.slice(-2))).toEqual(["c5"]);
    expect(sections.closed.map((j) => j.id.slice(-2))).toEqual(["c6", "c7"]);
  });

  it("given on the way, when the board is split, then it is in progress", () => {
    expect(boardSections(board({ openNow: [job("c1", "on_the_way")] })).inProgress).toHaveLength(1);
  });
});

describe("isEmptyBoard", () => {
  it("given no jobs on any list, when the board shows, then it is empty", () => {
    expect(isEmptyBoard(board())).toBe(true);
  });

  it("given only a closed job, when the board shows, then it is not empty", () => {
    expect(isEmptyBoard(board({ closed: [job("c6", "done")] }))).toBe(false);
  });
});

describe("elapsed", () => {
  const since = "2026-12-14T15:00:00.000Z";
  const at = (minutes: number) => new Date(Date.parse(since) + minutes * 60_000 + 30_000);

  it("given under an hour, when the time is shown, then it is minutes only", () => {
    expect(elapsed(since, at(4))).toEqual({ hours: 0, minutes: 4 });
  });

  it("given over an hour, when the time is shown, then it is hours and minutes", () => {
    expect(elapsed(since, at(65))).toEqual({ hours: 1, minutes: 5 });
  });

  it('given minutes, when the card shows them, then it reads "4 min" under an hour and "1 h 5 min" after', () => {
    expect(elapsedText(since, at(4))).toBe("4 min");
    expect(elapsedText(since, at(65))).toBe("1 h 5 min");
  });

  it("given a phone clock behind the server, when the time is shown, then it is never negative", () => {
    expect(elapsed(since, new Date(Date.parse(since) - 90_000))).toEqual({ hours: 0, minutes: 0 });
  });
});

describe("refreshEvery", () => {
  it("given the board on screen with the app in front, when it refreshes, then it asks again within 5 seconds", () => {
    const every = refreshEvery({ appActive: true, focused: true, errorCode: null });
    expect(every).toBe(BOARD_REFRESH_MS);
    expect(BOARD_REFRESH_MS).toBeLessThan(5000);
  });

  it("given the app in the background or Today not on screen, when time passes, then the board stops asking", () => {
    expect(refreshEvery({ appActive: false, focused: true, errorCode: null })).toBe(false);
    expect(refreshEvery({ appActive: true, focused: false, errorCode: null })).toBe(false);
  });

  it("given access is gone (403 or 404), when time passes, then the board stops asking; a passing failure keeps asking", () => {
    expect(refreshEvery({ appActive: true, focused: true, errorCode: "permission_denied" })).toBe(
      false,
    );
    expect(refreshEvery({ appActive: true, focused: true, errorCode: "not_found" })).toBe(false);
    expect(refreshEvery({ appActive: true, focused: true, errorCode: "service_unavailable" })).toBe(
      BOARD_REFRESH_MS,
    );
  });
});

describe("boardState", () => {
  it("given a board read once, when a reload fails, then the last board stays", () => {
    expect(boardState({ isPending: false, hasData: true, errorCode: "internal" })).toBe("ready");
  });

  it("given a board read once, when access is gone (403 or 404), then the held board no longer shows", () => {
    expect(boardState({ isPending: false, hasData: true, errorCode: "permission_denied" })).toBe(
      "failed",
    );
    expect(boardState({ isPending: false, hasData: true, errorCode: "not_found" })).toBe("failed");
  });

  it("given the first read, when it is on its way, fails or the phone is offline, then loading, failed or offline shows", () => {
    expect(boardState({ isPending: true, hasData: false, errorCode: null })).toBe("loading");
    expect(boardState({ isPending: false, hasData: false, errorCode: "internal" })).toBe("failed");
    expect(boardState({ isPending: false, hasData: false, errorCode: "service_unavailable" })).toBe(
      "offline",
    );
  });
});

// Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481).
describe("status words on the board", () => {
  it("Given a taken job in each status, when the Today board and its job actions show it, then it has the shared word, under With a tech", () => {
    const taken = (["accepted", "on_the_way", "arrived"] as const).map((one) => job("c1", one));

    const rows = taken.map((one) => inProgressDetail(one, []));
    const sheets = taken.map((one) => jobActions(one, A, {}).status);

    expect(rows).toEqual(["Ann · Accepted", "Ann · On the way", "Ann · Arrived"]);
    expect(sheets).toEqual(["Accepted", "On the way", "Arrived"]);
    expect(boardSections(board({ openNow: taken })).inProgress).toEqual(taken);
    expect(t("board.inProgress")).toBe("With a tech");
    expect(t("board.inProgressHint")).toBe("Techs have these jobs now");
  });

  it('Given a job with no tech, when the Today board shows it, then its card says Needs a tech and how long it waits, and "Offered to 2 techs" stays a note', () => {
    const waits = elapsedText("2026-12-14T15:00:00.000Z", new Date("2026-12-14T15:04:00.000Z"));

    expect(t("board.noTechYet", { time: waits })).toBe("Needs a tech · 4 min");
    expect(t("board.offeredTo", { count: 2 })).toBe("Offered to 2 techs");
  });
});

// Spec: agent-os/specs/2026-12-15-0800-unavailable-mark (acceptance "Board (Today)").
describe("unavailable mark on the board (B149)", () => {
  const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
  const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
  const danisJob: BoardJob = { ...job("c2", "on_the_way"), techName: "Dani", techId: DANI };

  it('Given a job on the way of an unavailable tech, when the board shows, then the row reads "Dani · On the way · Unavailable"', () => {
    const unavailable = unavailableIdsOf({ techIds: [DANI] });

    const detail = inProgressDetail(danisJob, unavailable);

    expect(detail).toBe("Dani · On the way · Unavailable");
  });

  it('Given a job on the way of an available tech, when the board shows, then the row reads "Dani · On the way"', () => {
    const unavailable = unavailableIdsOf({ techIds: [MIKE] });

    const detail = inProgressDetail(danisJob, unavailable);

    expect(detail).toBe("Dani · On the way");
  });

  it("Given the unavailable list fails, when the board shows, then the rows show with no mark and the board does not show an error", () => {
    const unavailable = unavailableIdsOf(undefined);

    const detail = inProgressDetail(danisJob, unavailable);
    const state = boardState({ isPending: false, hasData: true, errorCode: null });

    expect(unavailable).toEqual([]);
    expect(detail).toBe("Dani · On the way");
    expect(state).toBe("ready");
  });

  it("Given the board is asked again, when it refreshes, then the unavailable list is asked on the same schedule and stops with it", () => {
    const views = [
      { appActive: true, focused: true, errorCode: null },
      { appActive: false, focused: true, errorCode: null },
      { appActive: true, focused: false, errorCode: null },
      { appActive: true, focused: true, errorCode: "permission_denied" },
      { appActive: true, focused: true, errorCode: "not_found" },
      { appActive: true, focused: true, errorCode: "service_unavailable" },
    ];

    const schedules = views.map((view) =>
      unavailableRefreshEvery({
        appActive: view.appActive,
        focused: view.focused,
        boardErrorCode: view.errorCode,
      }),
    );

    expect(schedules).toEqual(views.map((view) => refreshEvery(view)));
    expect(schedules[0]).toBe(BOARD_REFRESH_MS);
  });
});
