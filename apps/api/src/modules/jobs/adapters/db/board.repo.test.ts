import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createBoardRepo } from "./board.repo";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";

const savedRow = {
  id: JOB,
  number: 1042,
  customer_name: "Derrick Cho",
  status: "on_the_way",
  urgent: true,
  scheduled_at: null,
  job_type: { name: "Car lockout", icon: "car" },
  tech_id: ANN,
  tech_name: "Ann",
  since: "2026-12-14T16:48:00.123456+00:00",
  offered_to: 0,
  amount_cents: null,
};

describe("board repo", () => {
  it("given a board, when it is read, then jobs.board runs as the caller and rows and times are mapped", async () => {
    const db = createFakeDb(() => [
      {
        answer: {
          time_zone: "America/New_York",
          day: "2026-12-14",
          open_now: [savedRow],
          today: [
            {
              ...savedRow,
              scheduled_at: "2026-12-14T20:00:00+00:00",
              tech_id: null,
              tech_name: null,
            },
          ],
          closed: [{ ...savedRow, status: "done", amount_cents: 18000 }],
          revenue_cents: 18000,
        },
      },
    ]);
    const board = await createBoardRepo(db).read(OLIVE, BUSINESS);
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS] });
    expect(db.calls[0]?.text).toContain("jobs.board($1)");
    expect(board).toEqual({
      timeZone: "America/New_York",
      day: "2026-12-14",
      openNow: [
        {
          id: JOB,
          number: 1042,
          customerName: "Derrick Cho",
          status: "on_the_way",
          urgent: true,
          scheduledAt: null,
          jobType: { name: "Car lockout", icon: "car" },
          techId: ANN,
          techName: "Ann",
          since: "2026-12-14T16:48:00.123Z",
          offeredTo: 0,
          amountCents: null,
        },
      ],
      today: [
        expect.objectContaining({
          scheduledAt: "2026-12-14T20:00:00.000Z",
          techId: null,
          techName: null,
        }),
      ],
      closed: [expect.objectContaining({ status: "done", amountCents: 18000 })],
      revenueCents: 18000,
    });
  });

  it("given a row with an address, when it is read, then the address is dropped", async () => {
    const db = createFakeDb(() => [
      {
        answer: {
          time_zone: "America/New_York",
          day: "2026-12-14",
          open_now: [{ ...savedRow, address: "1 Main St" }],
          today: [],
          closed: [],
          revenue_cents: 0,
        },
      },
    ]);
    const board = await createBoardRepo(db).read(OLIVE, BUSINESS);
    expect(board.openNow[0]).not.toHaveProperty("address");
  });

  // Spec: agent-os/specs/2026-12-15-1150-board-row-details
  const answerWith = (row: Record<string, unknown>) => ({
    answer: {
      time_zone: "America/New_York",
      day: "2026-12-14",
      open_now: [row],
      today: [],
      closed: [],
      revenue_cents: 0,
    },
  });

  it("given the database answer, when the repo reads it, then customer_name becomes customerName", async () => {
    const named = createFakeDb(() => [answerWith(savedRow)]);
    const unnamed = createFakeDb(() => [answerWith({ ...savedRow, customer_name: null })]);

    const board = await createBoardRepo(named).read(OLIVE, BUSINESS);
    const blank = await createBoardRepo(unnamed).read(OLIVE, BUSINESS);

    expect(board.openNow[0]?.customerName).toBe("Derrick Cho");
    expect(board.openNow[0]).not.toHaveProperty("customer_name");
    expect(blank.openNow[0]?.customerName).toBeNull();
  });

  it("given the database answer, when the repo reads it, then a missing or non-text customer_name fails the parse", async () => {
    const { customer_name: _dropped, ...withoutName } = savedRow;
    const missing = createFakeDb(() => [answerWith(withoutName)]);
    const notText = createFakeDb(() => [answerWith({ ...savedRow, customer_name: 42 })]);

    const readMissing = createBoardRepo(missing).read(OLIVE, BUSINESS);
    const readNotText = createBoardRepo(notText).read(OLIVE, BUSINESS);

    await expect(readMissing).rejects.toThrow();
    await expect(readNotText).rejects.toThrow();
  });
});
