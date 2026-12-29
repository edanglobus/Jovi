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
  tax_cents: null,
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
          closed: [{ ...savedRow, status: "done", amount_cents: 18000, tax_cents: 1440 }],
          revenue_cents: 19440,
          needs_you: [
            {
              reason: "late",
              job: savedRow,
              late_since: "2026-12-14T16:00:00.123456+00:00",
              tech_phone: null,
            },
            { reason: "no_tech", job: savedRow },
            {
              reason: "not_closed",
              job: savedRow,
              jobs: 2,
              since_day: "2026-12-13",
              tech_name: "Ann",
            },
            {
              reason: "question",
              job: savedRow,
              tech_name: "Ann",
              asked_at: "2026-12-14T15:00:00+00:00",
            },
            {
              reason: "balance",
              tech_id: ANN,
              tech_name: "Ann",
              balance_cents: -31000,
              jobs: 6,
              settled_at: null,
            },
          ],
          needs_you_count: 5,
          unpaid: { invoices: 2, total_cents: 19784 },
          coming_up: { jobs: [savedRow], count: 12 },
          techs: [
            {
              id: ANN,
              name: "Ann",
              phone: "+15550000001",
              available: true,
              now: { job: savedRow, start: "2026-12-14T16:00:00+00:00" },
              free_until: null,
            },
            {
              id: OLIVE,
              name: null,
              phone: null,
              available: false,
              now: null,
              free_until: "2026-12-14T20:00:00+00:00",
            },
          ],
          totals: {
            jobs: 4,
            done: 1,
            in_progress: 1,
            booked_cents: 89500,
            techs_owe_cents: 41650,
          },
          settle_up_on: "2026-12-18",
          left_today: {
            done_cents: 3500,
            open: [
              {
                price_cents: 10000,
                parts_cents: 2500,
                tax_basis_points: 800,
                job_percent: 25,
                job_type_percent: 55,
                tech_percent: null,
                business_percent: 40,
                tech_owns: false,
                tech_shares_tax: true,
              },
            ],
          },
        },
      },
    ]);
    const board = await createBoardRepo(db).read(OLIVE, BUSINESS);
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS] });
    expect(db.calls[0]?.text).toContain("jobs.board($1)");
    const row = expect.objectContaining({ id: JOB, customerName: "Derrick Cho", techId: ANN });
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
          taxCents: null,
        },
      ],
      today: [
        expect.objectContaining({
          scheduledAt: "2026-12-14T20:00:00.000Z",
          techId: null,
          techName: null,
        }),
      ],
      closed: [expect.objectContaining({ status: "done", amountCents: 18000, taxCents: 1440 })],
      revenueCents: 19440,
      seesPaid: false,
      // Spec: agent-os/specs/2026-12-22-1807-today-api (B375).
      needsYou: [
        { reason: "late", job: row, lateSince: "2026-12-14T16:00:00.123Z", techPhone: null },
        { reason: "no_tech", job: row },
        { reason: "not_closed", job: row, jobs: 2, sinceDay: "2026-12-13", techName: "Ann" },
        { reason: "question", job: row, techName: "Ann", askedAt: "2026-12-14T15:00:00.000Z" },
        {
          reason: "balance",
          techId: ANN,
          techName: "Ann",
          balanceCents: -31000,
          jobs: 6,
          settledAt: null,
        },
      ],
      needsYouCount: 5,
      // Spec: agent-os/specs/2026-12-24-0935-unpaid-needs-you (B590).
      unpaid: { invoices: 2, totalCents: 19784 },
      // Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs (B761).
      comingUp: { jobs: [row], count: 12 },
      techs: [
        {
          id: ANN,
          name: "Ann",
          phone: "+15550000001",
          available: true,
          now: { job: row, start: "2026-12-14T16:00:00.000Z" },
          freeUntil: null,
        },
        {
          id: OLIVE,
          name: null,
          phone: null,
          available: false,
          now: null,
          freeUntil: "2026-12-14T20:00:00.000Z",
        },
      ],
      totals: { jobs: 4, done: 1, inProgress: 1, bookedCents: 89500, techsOweCents: 41650 },
      settleUpOn: "2026-12-18",
      // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B897)
      leftToday: {
        doneCents: 3500,
        open: [
          {
            priceCents: 10000,
            partsCents: 2500,
            taxBasisPoints: 800,
            jobPercent: 25,
            jobTypePercent: 55,
            techPercent: null,
            businessPercent: 40,
            techOwns: false,
            techSharesTax: true,
          },
        ],
      },
    });
  });

  it("given a row with an address and the customer's phone, when it is read, then the address stays and the phone is dropped", async () => {
    const db = createFakeDb(() => [
      {
        answer: {
          time_zone: "America/New_York",
          day: "2026-12-14",
          open_now: [{ ...savedRow, address: "1 Main St", customer_phone: "+15555550100" }],
          today: [],
          closed: [],
          revenue_cents: 0,
          needs_you: [],
          needs_you_count: 0,
          unpaid: null,
          coming_up: { jobs: [], count: 0 },
          techs: [],
          totals: { jobs: 0, done: 0, in_progress: 0, booked_cents: 0, techs_owe_cents: null },
          settle_up_on: "2026-12-18",
        },
      },
    ]);
    const board = await createBoardRepo(db).read(OLIVE, BUSINESS);
    expect(board.openNow[0]).toHaveProperty("address", "1 Main St");
    expect(JSON.stringify(board)).not.toContain("+15555550100");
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
      needs_you: [],
      needs_you_count: 0,
      unpaid: null,
      coming_up: { jobs: [], count: 0 },
      techs: [],
      totals: { jobs: 0, done: 0, in_progress: 0, booked_cents: 0, techs_owe_cents: null },
      settle_up_on: "2026-12-18",
    },
  });

  it("given owed jobs in the answer, then who may see what is paid does; null or left out by an older database, then not", async () => {
    const read = (owed: object) => {
      const { answer } = answerWith(savedRow);
      const db = createFakeDb(() => [{ answer: { ...answer, ...owed } }]);
      return createBoardRepo(db).read(OLIVE, BUSINESS);
    };

    expect((await read({ owed_jobs: [] })).seesPaid).toBe(true);
    expect((await read({ owed_jobs: null })).seesPaid).toBe(false);
    expect((await read({})).seesPaid).toBe(false);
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
