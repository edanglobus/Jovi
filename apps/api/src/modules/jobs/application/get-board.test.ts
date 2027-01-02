import type { Board } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { getBoard } from "./get-board";
import type { BoardRead, DayMoney } from "./ports";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

const board: BoardRead = {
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
  leftToday: null,
  seesPaid: true,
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
    const { leftToday: _left, seesPaid: _sees, ...answer } = board;
    expect(await read(OLIVE, BUSINESS)).toEqual({
      ...answer,
      totals: {
        ...board.totals,
        leftCents: null,
        leftWithTaxCents: null,
        paidCents: 0,
        paidBeforeTaxCents: 0,
      },
    });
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
    } as unknown as BoardRead;

    const answer = await getBoard({ boards: { read: async () => mine } })(OLIVE, BUSINESS);

    expect(answer.techs.map(({ phone }) => phone)).toEqual([null, "+15125550100"]);
    expect(
      answer.needsYou.map((item) => (item.reason === "late" ? item.techPhone : "other")),
    ).toEqual([null, "+15125550100"]);
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B923)
describe("what came in today", () => {
  it("Given a done job whose invoice waits, then what was paid leaves out its price and its tax, and the revenue keeps them", async () => {
    const done = (own: object) => ({ status: "done", amountCents: 10_000, taxCents: 800, ...own });
    const read = {
      ...board,
      closed: [done({ isUnpaid: false }), done({ isUnpaid: true }), done({ taxCents: null })],
      revenueCents: 31_600,
    } as unknown as BoardRead;

    const answer = await getBoard({ boards: { read: async () => read } })(OLIVE, BUSINESS);

    expect(answer.totals.paidCents).toBe(20_800);
    expect(answer.totals.paidBeforeTaxCents).toBe(20_000);
    expect(answer.revenueCents).toBe(31_600);
  });

  it("Given someone who can't see invoices, then what was paid is not said, as it would be wrong", async () => {
    const boards = { read: async () => ({ ...board, revenueCents: 31_600, seesPaid: false }) };

    const answer = await getBoard({ boards })(OLIVE, BUSINESS);

    expect(answer.totals.paidCents).toBeNull();
    expect(answer.totals.paidBeforeTaxCents).toBeNull();
    expect(answer).not.toHaveProperty("seesPaid");
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B897)
describe("what is left for the business today", () => {
  const job = (own: Partial<DayMoney["open"][number]>) => ({
    priceCents: 10_000,
    partsCents: 0,
    taxBasisPoints: null,
    jobPercent: null,
    jobTypePercent: null,
    techPercent: null,
    businessPercent: 40,
    techOwns: false,
    techSharesTax: false,
    ...own,
  });
  const left = async (doneCents: number, open: DayMoney["open"]) => {
    const boards = { read: async () => ({ ...board, leftToday: { doneCents, open } }) };
    return (await getBoard({ boards })(OLIVE, BUSINESS)).totals.leftCents;
  };

  it("Given done and open jobs, when the board is read, then it is the saved rest of the done ones and the price of the open ones without the tech's part and the parts", async () => {
    expect(await left(3500, [])).toBe(3500);
    expect(await left(3500, [job({}), job({ partsCents: 2000, techPercent: 50 })])).toBe(
      3500 + 6000 + 4000,
    );
  });

  it("Given the owner's own job, then it counts whole, also with a percent set", async () => {
    expect(await left(0, [job({ techOwns: true, techPercent: 70, jobPercent: 50 })])).toBe(10_000);
  });

  it("Given a price of zero, parts that cost more than the price, or an odd cent, then the rest rounds as the close does: the odd cent is the business's", async () => {
    expect(await left(0, [job({ priceCents: 0 })])).toBe(0);
    // A loss of 10.01: the tech carries 4.00, the business 6.01.
    expect(await left(0, [job({ priceCents: 1000, partsCents: 2001 })])).toBe(-601);
    expect(await left(0, [job({ priceCents: 101, techPercent: 50 })])).toBe(51);
  });

  it("Given a business that shares the tax with its techs, then the tech's part of the tax comes off", async () => {
    // 40% of 108.00 is 43.20.
    expect(await left(0, [job({ taxBasisPoints: 800, techSharesTax: true })])).toBe(5680);
  });

  // Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B1004)
  it("Given tax, then the same jobs with their tax are beside it, without the part a tech gets of it", async () => {
    const closed = [
      { amountCents: 10_000, taxCents: 800 },
      { amountCents: null, taxCents: 0 },
    ] as Board["closed"];
    const withTax = async (open: DayMoney["open"]) => {
      const boards = {
        read: async () => ({ ...board, closed, leftToday: { doneCents: 6000, open } }),
      };
      return (await getBoard({ boards })(OLIVE, BUSINESS)).totals.leftWithTaxCents;
    };

    expect(await withTax([])).toBe(6800);
    expect(await withTax([job({ taxBasisPoints: 800 })])).toBe(6800 + 6000 + 800);
    // The tech's 40% of the 8.00 is theirs.
    expect(await withTax([job({ taxBasisPoints: 800, techSharesTax: true })])).toBe(
      6800 + 5680 + 800,
    );
  });

  it("Given a business with no jobs today, then it is 0, not null", async () => {
    expect(await left(0, [])).toBe(0);
  });
});
