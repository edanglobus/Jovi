// The short New job form's people, job types, board and API for its tests (B379).
import type { ApiResult, CustomerLookup, JobType, TechFreeAt, TodayTech } from "@jovi/shared";
import type { DraftStorage } from "./draft-store";
import { emptyDraft, type NewJobDraft } from "./form";

export const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const B = "0193b6a0-7c00-7000-8000-00000000000b";
export const OWNER = "0193b6a0-7c00-7000-8000-0000000000a0";
export const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
export const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
export const BO = "0193b6a0-7c00-7000-8000-0000000000a3";
export const LOCKOUT = "0193b6a0-7c00-7000-8000-0000000000e1";
export const CHICAGO = "America/Chicago";
/** 9:07 AM in Chicago, 10:07 AM in New York. */
export const NOW = new Date("2026-12-15T15:07:00.000Z");
/** 2:00 PM of that day in Chicago. */
export const TWO_PM = "2026-12-15T20:00:00.000Z";

export const lockout: JobType = {
  id: LOCKOUT,
  key: "lockout",
  name: "Lockout",
  icon: "key",
  durationMinutes: 45,
  priceMinCents: 12000,
  priceMaxCents: 22000,
  fields: [
    { key: "door", label: "Door", type: "text", required: true },
    { key: "floors", label: "Floors", type: "number", required: false },
  ],
};

export const sarah: CustomerLookup = {
  id: "0193b6a0-7c00-7000-8000-0000000000f1",
  businessId: A,
  phone: "+15122014410",
  name: "Sarah Miller",
  pastJobCount: 3,
  lastAddress: "12 Oak St, Austin, TX 78701",
  email: null,
  company: null,
  properties: [],
  lastJobAmountCents: 18000,
};

/** A draft that may be sent: phone, address, job type and its required field. */
export const filled = (parts: Partial<NewJobDraft> = {}): NewJobDraft => ({
  ...emptyDraft(JOB),
  phone: "512-201-4410",
  street: "12 Oak St",
  jobTypeId: LOCKOUT,
  customFields: { door: "Front" },
  ...parts,
});

const tech = (id: string, name: string, parts: Partial<TodayTech> = {}): TodayTech => ({
  id,
  name,
  phone: null,
  available: true,
  now: null,
  freeUntil: null,
  ...parts,
});
const onAJob = { start: "2026-12-15T14:00:00.000Z" } as unknown as NonNullable<TodayTech["now"]>;

/** The board: the owner, Mike free, Dani free until 5:15 PM in Chicago, Bo on a job. */
export const boardTechs: TodayTech[] = [
  tech(OWNER, "Olive Owner"),
  tech(MIKE, "Mike Tan"),
  tech(DANI, "Dani Reyes", { freeUntil: "2026-12-15T23:15:00.000Z" }),
  tech(BO, "Bo Lind", { now: onAJob }),
];
const [, mikeTech, daniTech, boTech] = boardTechs as [TodayTech, TodayTech, TodayTech, TodayTech];
/** What shared's `techsOf(boardTechs, OWNER)` gives. */
export const board = { others: [mikeTech, daniTech, boTech], freeNow: [mikeTech, daniTech] };
export const onlyMike = { others: [mikeTech], freeNow: [mikeTech] };
export const nobodyFree = { others: [boTech], freeNow: [] };
export const offTech = tech("0193b6a0-7c00-7000-8000-0000000000a4", "Kim Off", {
  available: false,
});

export const created: ApiResult<unknown> = {
  ok: true,
  value: { job: { id: JOB }, customer: null },
};
export const assigned: ApiResult<unknown> = { ok: true, value: { job: { id: JOB } } };
export const offered = (count: number): ApiResult<unknown> => ({
  ok: true,
  value: {
    job: { id: JOB },
    offers: Array.from({ length: count }, (_, i) => ({ id: `o${i}`, techId: `t${i}` })),
  },
});
export const offline: ApiResult<unknown> = {
  ok: false,
  error: { code: "service_unavailable", message: "No connection" },
};
export const hasOpenJob: ApiResult<unknown> = {
  ok: false,
  status: 409,
  error: { code: "open_job_exists", message: "This phone has an open job" },
};

/** One tech in an answer of who is free at a chosen time (B567). */
export const freeAt = (techId: string, parts: Partial<TechFreeAt> = {}): TechFreeAt => ({
  techId,
  isFree: true,
  freeUntil: null,
  takesOffers: true,
  ...parts,
});
export const freeAtAnswer = (...techs: TechFreeAt[]): ApiResult<unknown> => ({
  ok: true,
  value: { techs },
});

export interface Sent {
  route: string;
  input: {
    params?: { jobId?: string };
    query?: Record<string, unknown>;
    body?: Record<string, unknown>;
  };
}

/** A fake `api.call`: records each call and answers from the queue, by route id. */
export function fakeCall(answers: Record<string, ApiResult<unknown>[]>) {
  const sent: Sent[] = [];
  const call = async (route: { id: string }, input: Sent["input"]) => {
    sent.push({ route: route.id, input });
    const next = answers[route.id]?.shift();
    if (!next) throw new Error(`no answer queued for ${route.id}`);
    return next;
  };
  return {
    call: call as never,
    sent,
    routes: () => sent.map((one) => one.route),
    bodies: (route: string) =>
      sent.filter((one) => one.route === route).map((one) => one.input.body),
  };
}

export function memoryStorage(): DraftStorage & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  };
}
