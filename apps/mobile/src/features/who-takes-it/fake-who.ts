// Data and a fake API for this feature's tests. Now is 2:10 PM, Tuesday Dec 22 2026 in Chicago;
// Kevin's job is at 3:00 PM for an hour.
import type { ApiResult, FreeTech, FreeTechs, JobDetail } from "@jovi/shared";

export const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
export const BUSINESS_B = "0193b6a0-7c00-7000-8000-00000000000b";
export const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const OTHER_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
export const ME = "0193b6a0-7c00-7000-8000-0000000000a0";
export const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a1";
export const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
export const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
export const NOW = new Date("2026-12-22T20:10:00.000Z");
const AT_THREE = "2026-12-22T21:00:00.000Z";

export const tech = (id: string, name: string, parts: Partial<FreeTech> = {}): FreeTech => ({
  id,
  name,
  current: false,
  overlapMinutes: 0,
  freeFrom: null,
  freeUntil: null,
  jobsThatDay: 1,
  clashes: [],
  ...parts,
});
export const carlos = tech(CARLOS, "Carlos Mendez");
export const mike = tech(MIKE, "Mike Tan");
export const clash = (start: string, minutes: number) => ({ jobId: OTHER_JOB, start, minutes });
/** Dani has a job from 2:30 to 4:00 PM. */
export const daniBusy = tech(DANI, "Dani", {
  overlapMinutes: 60,
  clashes: [clash("2026-12-22T20:30:00.000Z", 90)],
});

export const freeTechs = (techs: FreeTech[], parts: Partial<FreeTechs> = {}): FreeTechs => ({
  jobId: JOB,
  timeZone: "America/Chicago",
  start: AT_THREE,
  minutes: 60,
  techs,
  job: { number: 1042, customerName: "Kevin Brooks", quotedPriceCents: null, offeredTo: 0 },
  ...parts,
});

export const jobDetail = (parts: Partial<JobDetail> = {}): JobDetail => ({
  id: JOB,
  number: 1042,
  businessId: BUSINESS,
  status: "new",
  urgent: false,
  scheduledAt: AT_THREE,
  createdAt: "2026-12-22T18:00:00.000Z",
  leadSource: null,
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  durationMinutes: 60,
  jobType: {
    name: "Car key",
    icon: "key",
    priceMinCents: null,
    priceMaxCents: null,
    durationMinutes: 60,
  },
  techId: null,
  techName: null,
  quotedPriceCents: null,
  jobPercent: null,
  customer: null,
  timeline: [],
  openOffers: [],
  declinedTechIds: [],
  customFieldList: [],
  givenBack: null,
  ...parts,
});

export const ok = (value: unknown = {}): ApiResult<unknown> => ({ ok: true, value });
export const fail = (
  code: string,
  details?: { path: string; message: string }[],
): ApiResult<unknown> => ({
  ok: false,
  status: 400,
  error: { code, message: code, ...(details && { details }) },
});
/** What the API client gives when no answer came. */
export const noAnswer = (): ApiResult<unknown> => ({
  ok: false,
  error: { code: "service_unavailable", message: "No connection" },
});

interface Input {
  params?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
}
type Answer = ApiResult<unknown> | Promise<ApiResult<unknown>>;

/** Answers each route from its queue; the last answer repeats. */
export function fakeCall(answers: Record<string, Answer[]>) {
  const sent: { route: string; input: Input }[] = [];
  const call = async (route: { id: string }, input: Input) => {
    sent.push({ route: route.id, input });
    const queue = answers[route.id] ?? [];
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (!next) throw new Error(`no answer for ${route.id}`);
    return next;
  };
  return { call: call as never, sent, bodies: () => sent.map(({ input }) => input.body) };
}

/** An answer the test gives later. */
export function later() {
  let answer: (result: ApiResult<unknown>) => void = () => undefined;
  const promise = new Promise<ApiResult<unknown>>((resolve) => {
    answer = resolve;
  });
  return { promise, answer };
}
