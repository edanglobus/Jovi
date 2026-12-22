// Test builders for the owner board (/v1/board) and balances (/v1/balances) answers, typed by
// the contract. Never shipped; lives outside src/ with the other test helpers.
import type { Balance, Board, BoardJob } from "@jovi/shared";

export const NOW = new Date("2026-12-15T18:00:00Z");

/** An ISO time `minutes` before NOW. */
export const minutesAgo = (minutes: number, now: Date = NOW) =>
  new Date(now.getTime() - minutes * 60_000).toISOString();

// A row with a tech name always carries the tech id (B283: a null name with an id is a removed person).
const MARCO = "0193b6a0-7c00-7000-8000-0000000000e1";
const DANA = "0193b6a0-7c00-7000-8000-0000000000e2";

let next = 0;
const id = () => {
  next += 1;
  return `0193b6a0-7c00-7000-8000-${String(next).padStart(12, "0")}`;
};

export function boardJob(overrides: Partial<BoardJob> = {}): BoardJob {
  return {
    id: id(),
    number: 1001,
    customerName: null,
    status: "new",
    urgent: false,
    scheduledAt: null,
    jobType: { name: "Lockout", icon: "key" },
    techId: null,
    techName: null,
    since: minutesAgo(5),
    offeredTo: 0,
    amountCents: null,
    ...overrides,
  };
}

export function board(overrides: Partial<Board> = {}): Board {
  return {
    timeZone: "America/Chicago",
    day: "2026-12-15",
    openNow: [],
    today: [],
    closed: [],
    revenueCents: 0,
    needsYou: [],
    needsYouCount: 0,
    techs: [],
    totals: { jobs: 0, done: 0, inProgress: 0, bookedCents: 0, techsOweCents: null },
    settleUpOn: "2026-12-18",
    ...overrides,
  };
}

export const balance = (balanceCents: number): Balance => ({
  techId: id(),
  techName: null,
  balanceCents,
});

/** 1 new, 1 offered, 2 taken, 1 later today, 3 closed (2 done, 1 canceled). */
export function busyBoard(): Board {
  return board({
    revenueCents: 128064,
    openNow: [
      boardJob({ status: "new", since: minutesAgo(4), jobType: { name: "Rekey", icon: "key" } }),
      boardJob({
        status: "offered",
        since: minutesAgo(12),
        offeredTo: 3,
        urgent: true,
        jobType: { name: "Car lockout", icon: "car" },
      }),
      boardJob({
        status: "accepted",
        techId: MARCO,
        techName: "Marco",
        since: minutesAgo(20),
        jobType: { name: "Lock change", icon: "lock" },
      }),
      boardJob({
        status: "on_the_way",
        techId: DANA,
        techName: "Dana",
        since: minutesAgo(65),
        jobType: { name: "Safe opening", icon: "safe" },
      }),
    ],
    today: [
      boardJob({
        status: "new",
        scheduledAt: "2026-12-15T22:00:00Z",
        since: minutesAgo(30),
        jobType: { name: "Smart lock install", icon: "lock" },
      }),
    ],
    closed: [
      boardJob({
        status: "done",
        techId: MARCO,
        techName: "Marco",
        since: minutesAgo(90),
        amountCents: 100064,
        jobType: { name: "House lockout", icon: "home" },
      }),
      boardJob({
        status: "done",
        techId: DANA,
        techName: "Dana",
        since: minutesAgo(120),
        amountCents: 28000,
        jobType: { name: "Key copy", icon: "key" },
      }),
      boardJob({
        status: "canceled",
        techName: null,
        since: minutesAgo(150),
        jobType: { name: "Mailbox lock", icon: "lock" },
      }),
    ],
  });
}
