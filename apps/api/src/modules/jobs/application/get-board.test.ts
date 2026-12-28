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

  it("given an owner who also does jobs, when the board is read, then their own row and late job have no phone to call, and another tech's do (B882)", async () => {
    const DANI = "0193b6a0-7c00-7000-8000-0000000000d1";
    const tech = (id: string) => ({ id, name: "A", phone: "+15125550100", available: true });
    const late = (techId: string) => ({
      reason: "late",
      job: { techId },
      techPhone: "+15125550100",
    });
    const mine = {
      ...board,
      techs: [tech(OLIVE), tech(DANI)],
      needsYou: [late(OLIVE), late(DANI)],
    } as unknown as Board;

    const answer = await getBoard({ boards: { read: async () => mine } })(OLIVE, BUSINESS);

    expect(answer.techs.map(({ phone }) => phone)).toEqual([null, "+15125550100"]);
    expect(
      answer.needsYou.map((item) => (item.reason === "late" ? item.techPhone : "other")),
    ).toEqual([null, "+15125550100"]);
  });
});
