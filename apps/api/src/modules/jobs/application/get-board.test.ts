import type { Board } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { getBoard } from "./get-board";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

const board: Board = {
  timeZone: "America/New_York",
  day: "2026-12-14",
  openNow: [],
  today: [],
  closed: [],
  revenueCents: 0,
  needsYou: [],
  needsYouCount: 0,
  unpaid: null,
  comingUp: { jobs: [], count: 0 },
  techs: [],
  totals: { jobs: 0, done: 0, inProgress: 0, bookedCents: 0, techsOweCents: null },
  settleUpOn: "2026-12-18",
};

describe("getBoard", () => {
  it("given a business, when the board is read, then the repo's board comes back for that caller and business", async () => {
    const asked: string[][] = [];
    const read = getBoard({
      boards: {
        read: async (userId, businessId) => {
          asked.push([userId, businessId]);
          return board;
        },
      },
    });
    expect(await read(OLIVE, BUSINESS)).toEqual(board);
    expect(asked).toEqual([[OLIVE, BUSINESS]]);
  });
});
