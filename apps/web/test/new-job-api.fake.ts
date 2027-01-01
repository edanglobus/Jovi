// The fake API for the New job panel tests (B380). No app imports: vi.mock loads this file. Every ok
// answer is parsed with the contract's schema, so the fake cannot drift. Never shipped.
import {
  assignJob,
  type CustomerLookup,
  createJob,
  getBoard,
  getBusinessSplit,
  getBusinessTaxRate,
  getCalendar,
  getFreeTechs,
  type Job,
  type JobType,
  listJobTypes,
  listMembers,
  listTechsFreeAt,
  lookupCustomer,
  searchCustomers,
  searchJobs,
  sendOffers,
  suggestAddresses,
  type TechFreeAt,
  type TodayTech,
} from "@jovi/shared";
import { board } from "./board.fake";

export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const B = "0193b6a0-7c00-7000-8000-00000000000b";
export const AC = "0193b6a0-7c00-7000-8000-0000000000e1";
export const DRAIN = "0193b6a0-7c00-7000-8000-0000000000e2";
export const ME = "0193b6a0-7c00-7000-8000-0000000000a1";
export const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
export const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
export const BUSY = "0193b6a0-7c00-7000-8000-0000000000a4";
export const OFF = "0193b6a0-7c00-7000-8000-0000000000a5";
/** 9:00 AM in Chicago. */
export const NOW = new Date("2026-12-18T15:00:00Z");
export const OWNER = [
  "job.create",
  "job.assign",
  "job.accept",
  "job.view_all",
  "customer.view",
] as const;

export type Result =
  | { ok: true; value: unknown }
  | { ok: false; status?: number; error: { code: string; message: string; details?: unknown } };
export const ok = (value: unknown): Result => ({ ok: true, value });
export const failed = (code: string, details?: unknown, message = code): Result => ({
  ok: false,
  error: { code, message, ...(details === undefined ? {} : { details }) },
});
export const never = () => new Promise<Result>(() => undefined);

export const acType: JobType = {
  id: AC,
  key: "ac_service",
  name: "AC service call",
  icon: "fan",
  durationMinutes: 60,
  priceMinCents: 12000,
  priceMaxCents: 22000,
  fields: [{ key: "unit", label: "Make, model, year", type: "text", required: true }],
};
export const drainType: JobType = {
  ...acType,
  id: DRAIN,
  key: "drain",
  name: "Drain cleaning",
  priceMinCents: null,
  priceMaxCents: null,
  fields: [],
};
export const typeNamed = (name: string, n: number, minutes = 60): JobType => ({
  ...drainType,
  id: `0193b6a0-7c00-7000-8000-0000000001${String(n).padStart(2, "0")}`,
  key: `type_${n}`,
  name,
  durationMinutes: minutes,
});

export const maria: CustomerLookup = {
  id: "0193b6a0-7c00-7000-8000-0000000000d1",
  businessId: A,
  phone: "+17185550142",
  name: "Maria Lopez",
  pastJobCount: 4,
  lastAddress: "412 7th Ave, Brooklyn 11215",
  email: null,
  company: null,
  properties: [],
  lastJobAmountCents: 18500,
};

export const tech = (id: string, name: string, parts: Partial<TodayTech> = {}): TodayTech => ({
  id,
  name,
  phone: null,
  available: true,
  now: null,
  freeUntil: null,
  ...parts,
});

export const theJob: Job = {
  id: "0193b6a0-7c00-7000-8000-0000000000f1",
  number: 1001,
  businessId: A,
  customerId: maria.id,
  jobTypeId: DRAIN,
  status: "new",
  techId: null,
  address: "412 7th Ave",
  scheduledAt: null,
  urgent: false,
  quotedPriceCents: null,
  leadSource: null,
  notes: null,
  customFields: {},
  createdAt: NOW.toISOString(),
  stuck: false,
  durationMinutes: 60,
};

/**
 * As the API: without `only`, one named tech who takes no offers refuses the whole send; with it
 * they are skipped, and 409 when nobody is left. With no names they are not asked.
 */
const offered: Handler = ({ body }) => {
  const named = (body?.techIds as string[] | undefined) ?? [];
  const off = named.filter((id) => api.off.includes(id));
  if (body?.only === undefined && off.length > 0) {
    const details = named.flatMap((id, index) =>
      api.off.includes(id)
        ? [{ path: `techIds.${index}`, message: "Not available for offers" }]
        : [],
    );
    return failed("validation_failed", details, "Check the fields");
  }
  const askedTechIds = named.filter((id) => !api.off.includes(id)).sort();
  if (named.length > 0 && askedTechIds.length === 0) return failed("no_techs");
  return ok({
    job: theJob,
    offers: [{ techId: MIKE, sentAt: NOW.toISOString(), state: "open" }],
    askedTechIds: named.length > 0 ? askedTechIds : [MIKE],
    skipped: off.map((techId) => ({ techId, reason: "unavailable" })),
  });
};

export const freeTechsOf = (techs: { id: string; name: string; overlapMinutes?: number }[]) =>
  ok({
    jobId: theJob.id,
    timeZone: "America/Chicago",
    start: NOW.toISOString(),
    minutes: 60,
    techs: techs.map((one) => ({
      current: false,
      overlapMinutes: 0,
      freeFrom: null,
      freeUntil: null,
      jobsThatDay: 0,
      clashes: [],
      ...one,
    })),
    job: { number: 1001, customerName: null, quotedPriceCents: null, offeredTo: 0 },
  });

/** Who is free at a time (B499): free with no next job and taking offers, unless told. */
export const freeAt = (...techs: (Partial<TechFreeAt> & { techId: string })[]) =>
  ok({
    techs: techs.map((one) => ({ isFree: true, freeUntil: null, takesOffers: true, ...one })),
  });

type Input = {
  params?: Record<string, string>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
};
type Handler = (input: Input) => Result | Promise<Result>;

export const defaults = (): Record<string, Handler> => ({
  listJobTypes: () => ok({ jobTypes: [acType, drainType] }),
  lookupCustomer: () => ok({ customer: null }),
  searchCustomers: () => ok({ items: [], nextCursor: null, total: 0 }),
  suggestAddresses: () =>
    ok({
      suggestions: [
        { placeId: "place_1", mainText: "5200 McKinney Ave", secondaryText: "Dallas, TX 75205" },
      ],
    }),
  createJob: () => ok({ job: theJob, customer: null }),
  sendOffers: offered,
  assignJob: () => ok({ job: theJob, techNotified: true }),
  getBoard: () => ok(board({ techs: [tech(DANI, "Dani Reyes"), tech(MIKE, "Mike Tan")] })),
  getFreeTechs: () =>
    freeTechsOf([
      { id: DANI, name: "Dani Reyes" },
      { id: MIKE, name: "Mike Tan" },
    ]),
  listTechsFreeAt: () => freeAt({ techId: MIKE }, { techId: DANI }),
  getBusinessSplit: () => ok({ split: { businessId: A, defaultTechPercent: 35 } }),
  getCalendar: () =>
    ok({ timeZone: "America/Chicago", from: "2026-12-18", days: 1, techs: [], jobs: [] }),
});

const routes = Object.fromEntries(
  [
    listJobTypes,
    listMembers,
    listTechsFreeAt,
    lookupCustomer,
    searchCustomers,
    searchJobs,
    suggestAddresses,
    createJob,
    sendOffers,
    assignJob,
    getBoard,
    getFreeTechs,
    getBusinessSplit,
    getCalendar,
    getBusinessTaxRate,
  ].map((route) => [route.id, route]),
);

export const api = {
  calls: [] as { route: string; input: Input }[],
  answers: defaults(),
  /** Who takes no offers, whatever the board said last. */
  off: [OFF],
};
export const auth = { userId: ME };

export const apiModule = {
  getApi: () => ({
    call: async (route: { id: string }, input: Input) => {
      api.calls.push({ route: route.id, input });
      const known = routes[route.id];
      const handler = api.answers[route.id];
      if (!known || !handler) return failed("not_found");
      const answer = await handler(input);
      if (answer.ok)
        (known.response.schema as { parse: (v: unknown) => unknown }).parse(answer.value);
      return answer;
    },
  }),
};
export const authModule = { useBusinesses: () => ({}), useUserId: () => auth.userId };
