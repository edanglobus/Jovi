// Data and a fake API for this feature's tests. Now is 9:41 AM, Tuesday Dec 22 2026 in Chicago (UTC-6).
import type {
  ApiClient,
  ApiResult,
  Board,
  BoardJob,
  BusinessActions,
  TodayTech,
} from "@jovi/shared";

export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const B = "0193b6a0-7c00-7000-8000-00000000000b";
export const ME = "0193b6a0-7c00-7000-8000-0000000000a0";
export const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a1";
export const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
export const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
export const MIKE_PHONE = "+15125550142";
export const NOW = new Date("2026-12-22T15:41:00.000Z");
/** A UTC time of Dec 22 2026 by the clock in Chicago: at("13:30"). */
export const at = (clock: string, day = "2026-12-22") =>
  new Date(`${day}T${clock}:00-06:00`).toISOString();

export const OWNER = [
  "job.view_all",
  "job.create",
  "job.assign",
  "job.cancel",
  "team.manage",
  "business.manage",
  "customer.view",
  "balance.view_all",
  "settlement.manage",
];
export const TECH = ["job.accept", "job.update_status", "job.close"];
export const roles = (actions: string[] = OWNER) => ({ [A]: actions }) as BusinessActions;
export const without = (...gone: string[]) =>
  roles(OWNER.filter((action) => !gone.includes(action)));

export const me = {
  userId: ME,
  jobRoute: (businessId: string, jobId: string) =>
    ({ pathname: "/job/[jobId]", params: { jobId, businessId } }) as const,
};
export const viewOf = (businesses = roles()) => ({ now: NOW, businessId: A, businesses, me });

export const job = (end: string, parts: Partial<BoardJob> = {}): BoardJob => ({
  id: `0193b6a0-7c00-7000-8000-0000000000${end}`,
  number: 1042,
  customerName: "Sarah Miller",
  status: "accepted",
  urgent: false,
  scheduledAt: at("10:30"),
  jobType: { name: "Lockout", icon: "key" },
  techId: DANI,
  techName: "Dani",
  since: at("08:00"),
  offeredTo: 0,
  amountCents: null,
  ...parts,
});

export const kevins = job("c1", {
  customerName: "Kevin Brooks",
  jobType: { name: "Car key", icon: "car" },
  status: "new",
  scheduledAt: at("15:00"),
  techId: null,
  techName: null,
});
export const james = job("c2", {
  customerName: "James Carter",
  jobType: { name: "Rekey", icon: "key" },
  scheduledAt: at("09:00"),
  techId: MIKE,
  techName: "Mike",
});
export const sarahs = job("c3", { status: "on_the_way" });
export const lindas = job("c4", {
  customerName: "Linda Park",
  jobType: { name: "Smart lock install", icon: "lock" },
  scheduledAt: at("13:30"),
  techId: CARLOS,
  techName: "Carlos",
});

export const tech = (
  id: string,
  name: string | null,
  parts: Partial<TodayTech> = {},
): TodayTech => ({
  id,
  name,
  phone: null,
  available: true,
  now: null,
  freeUntil: null,
  ...parts,
});

export const board = (parts: Partial<Board> = {}): Board => ({
  timeZone: "America/Chicago",
  day: "2026-12-22",
  openNow: [],
  today: [],
  closed: [],
  revenueCents: 0,
  needsYou: [],
  needsYouCount: parts.needsYou?.length ?? 0,
  unpaid: null,
  comingUp: { jobs: [], count: 0 },
  techs: [],
  totals: { jobs: 0, done: 0, inProgress: 0, bookedCents: 0, techsOweCents: null, leftCents: null },
  settleUpOn: "2026-12-25",
  ...parts,
});

export type Answer = ApiResult<unknown>;
export const ok = (value: unknown): Answer => ({ ok: true, value });
export const refused = (code: string, status: number): Answer => ({
  ok: false,
  status,
  error: { code, message: code },
});
/** What the API client gives when no answer came. */
export const noAnswer: Answer = {
  ok: false,
  error: { code: "service_unavailable", message: "No connection" },
};

/** Gives `answer` to every call, until the test sets another. */
export function fakeApi(answer: Answer) {
  const asked: string[] = [];
  const fake = {
    answer,
    asked,
    api: {
      call: (async (route: { id: string }) => {
        asked.push(route.id);
        return fake.answer;
      }) as unknown as ApiClient["call"],
    },
  };
  return fake;
}
