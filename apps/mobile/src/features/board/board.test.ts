import { describe, expect, it } from "vitest";
import { A, B, me, roles, sarahs } from "../../../test/board.fake";
import { BOARD_REFRESH_MS, boardBusinesses, boardState, refreshEvery } from "./board";
import { jobActions } from "./job-actions";

const C = "0193b6a0-7c00-7000-8000-00000000000c";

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

// Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481). The rows' own words: techs.test.ts (B352).
describe("status words on the board", () => {
  it("Given a taken job in each status, when its Job actions shows it, then it has the shared word and who has it", () => {
    const taken = (["accepted", "on_the_way", "arrived"] as const).map((status) => ({
      ...sarahs,
      status,
    }));

    const sheets = taken.map((one) => jobActions(one, A, roles(), me)?.status);

    expect(sheets).toEqual(["Accepted, Dani", "On the way, Dani", "Arrived, Dani"]);
  });
});
