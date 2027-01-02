// The fake API of the customer and tech panels (B469), on top of jobs-page.fake.tsx. It holds one small
// business in memory, refuses as the API does (404 outside the business, 403 without the action), and
// reads every question and answer with its route's contract schema, so it can't drift. No app imports:
// `vi.mock` loads this file. Never shipped.
import {
  type CustomerCard,
  type CustomerFilters,
  type CustomerListItem,
  type JobsTableRow,
  type ListedBalance,
  type RouteContract,
  type SavedCustomerFilter,
  type TeamMember,
  type TimeOff,
  uuidv7,
} from "@jovi/shared";
import { useSyncExternalStore } from "react";
import { CLOSER, closeAnswers, closed, ME } from "./close-job.fake";
import { fillInvites, inviteAnswers, inviteWorld } from "./invites.fake";
import {
  A,
  api,
  auth,
  B,
  CARLOS,
  DANI,
  detailOf,
  failed,
  job,
  MIKE,
  moneyPreview,
  ok,
  sharePreview,
  tech,
  techsAnswer,
} from "./jobs-page.fake";
import { CHICAGO, tablePage } from "./jobs-table.fake";
import { defaults } from "./new-job-api.fake";

export const SARAH = "0193b6a0-7c00-7000-8000-0000000000c1";
export const JAMES = "0193b6a0-7c00-7000-8000-0000000000c2";
export const LOCKOUT_TYPE = "0193b6a0-7c00-7000-8000-0000000000d1";
export const SARAH_PHONE = "+15122014410";
export const SARAH_ADDRESS = "12 Oak St, Austin, TX 78701";
export const DANI_PHONE = "+15125550142";
/** The owner: every action but `team.erase`. */
export const EVERY = [
  ...CLOSER,
  "customer.edit",
  "balance.view_own",
  "balance.view_all",
  "settlement.manage",
];
export const without = (...actions: string[]) => EVERY.filter((one) => !actions.includes(one));

type Input = Record<string, Record<string, unknown>>;
type Answer = { ok: true; value: unknown } | { ok: false; error: { code: string } };
export type Person = Pick<
  CustomerListItem,
  "id" | "businessId" | "name" | "company" | "phone" | "lastAddress"
> &
  /** Only on the whole card. */
  Partial<Pick<CustomerCard, "email" | "emailAddedBy" | "properties">>;

/** The table's row, and the notes only a customer's jobs carry (B580). */
type FakeJob = JobsTableRow & { notes?: string | null };

export const world = {
  customers: [] as Person[],
  jobs: [] as FakeJob[],
  members: {} as Record<string, TeamMember[]>,
  balances: {} as Record<string, ListedBalance[]>,
  /** Every business's days off (B624); the tests keep them in business A. */
  timeOff: [] as TimeOff[],
  /** The mixes of filters the person keeps on Customers (B1002). */
  kept: [] as SavedCustomerFilter[],
  /** Routes that fail now, with their code. */
  fails: {} as Record<string, string>,
};
/** Fake answers or questions that broke the contract: a test must end with none. */
export const drift: string[] = [];

export const customer = (parts: Partial<Person> = {}): Person => ({
  id: SARAH,
  businessId: A,
  name: "Sarah Miller",
  company: null,
  phone: SARAH_PHONE,
  lastAddress: SARAH_ADDRESS,
  ...parts,
});

export const member = (parts: Partial<TeamMember> = {}): TeamMember => ({
  userId: DANI,
  name: "Dani Reyes",
  phone: DANI_PHONE,
  roleKey: "technician",
  roleName: "Technician",
  manages: false,
  takesJobs: true,
  active: true,
  techPercent: 40,
  percentInUse: 40,
  openJobs: 0,
  loginEmail: null,
  notes: null,
  ...parts,
});
export const mike = () =>
  member({
    userId: MIKE,
    name: "Mike Tan",
    phone: "+15125550178",
    techPercent: null,
    percentInUse: 35,
  });
const avi = () =>
  member({
    userId: ME,
    name: "Avi Cohen",
    phone: "+15125550100",
    roleKey: "owner",
    roleName: "Owner",
    manages: true,
    takesJobs: false,
    techPercent: null,
    percentInUse: 35,
  });

/** Sarah's done job: by Dani, today at 10:30 AM, $185. */
export const sarahJob = (parts: Partial<JobsTableRow> = {}) =>
  job({
    number: 1042,
    status: "done",
    jobType: { name: "Lockout", icon: "lock" },
    customerId: SARAH,
    customerName: "Sarah Miller",
    address: SARAH_ADDRESS,
    start: "2026-12-22T16:30:00.000Z",
    closedAt: "2026-12-22T17:30:00.000Z",
    amountCents: 18_500,
    paymentMethod: "cash",
    unpaidInvoice: null,
    quotedPriceCents: null,
    ...parts,
  });
/** Sarah's open job: Dani arrived, today at 1:30 PM, quoted $130. */
export const openSarahJob = (parts: Partial<JobsTableRow> = {}) =>
  sarahJob({
    number: 1044,
    status: "arrived",
    jobType: { name: "Rekey", icon: "key" },
    start: "2026-12-22T19:30:00.000Z",
    closedAt: null,
    amountCents: null,
    paymentMethod: null,
    unpaidInvoice: null,
    quotedPriceCents: 13_000,
    ...parts,
  });
/** Omar's job: Dani accepted it, today at 5:15 PM, quoted $130. */
export const omarJob = (parts: Partial<JobsTableRow> = {}) =>
  job({
    number: 1041,
    jobType: { name: "Rekey", icon: "key" },
    customerId: "0193b6a0-7c00-7000-8000-0000000000c3",
    ...parts,
  });
/** The four jobs of design/v4/side-panel/web-customer.png: $680.00. */
export const designJobs = () => [
  sarahJob(),
  sarahJob({
    number: 1030,
    jobType: { name: "Rekey", icon: "key" },
    techId: MIKE,
    techName: "Mike Tan",
    start: "2026-11-03T16:00:00.000Z",
    amountCents: 18_000,
  }),
  sarahJob({ number: 1020, start: "2026-08-14T16:00:00.000Z", amountCents: 16_500 }),
  sarahJob({
    number: 1010,
    jobType: { name: "Lock change", icon: "lock" },
    techId: CARLOS,
    techName: "Carlos Mendez",
    start: "2026-03-02T16:00:00.000Z",
    amountCents: 15_000,
  }),
];
/** Done jobs of Sarah, each a minute older than the one before. */
export const manySarahJobs = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    sarahJob({
      number: 1100 - i,
      start: new Date(Date.parse("2026-12-20T18:00:00.000Z") - i * 60_000).toISOString(),
    }),
  );

const listeners = new Set<() => void>();
export const authChanged = () => {
  for (const tell of listeners) tell();
};
const listen = (tell: () => void) => {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
};
/** As the auth door: a change of the person's businesses draws the page again. */
export const fakeAuth = {
  useBusinesses: () => useSyncExternalStore(listen, () => auth.businesses),
  useUserId: () => auth.userId,
};

const waiting = new Map<string, Promise<Answer | undefined>>();
/** The next answer of this route waits; the function lets it go, with another answer if given. */
export function hold(routeId: string) {
  let release: (answer?: Answer) => void = () => undefined;
  waiting.set(
    routeId,
    new Promise((resolve) => {
      release = resolve;
    }),
  );
  return release;
}

function refusal(route: RouteContract, input: Input): Answer | null {
  const businessId = (input.body?.businessId ??
    input.query?.businessId ??
    input.params?.businessId) as string | undefined;
  if (businessId === undefined) return null;
  const held = auth.businesses[businessId];
  if (!held) return failed("not_found") as Answer;
  if (route.access === "signed_in" || route.access === "public") return null;
  const wanted = typeof route.access === "string" ? [route.access] : route.access;
  return wanted.some((one) => held.includes(one)) ? null : (failed("permission_denied") as Answer);
}

/** The question as the API reads it; a wrong one is a test failure too. */
function readInput(route: RouteContract, input: Input): Input | null {
  const read = { ...input };
  for (const part of ["params", "query", "body"] as const) {
    const parsed = route[part]?.safeParse(input[part] ?? {});
    if (parsed?.success === false) {
      drift.push(`${route.id} was asked wrongly: ${parsed.error.message}`);
      return null;
    }
    if (parsed) read[part] = parsed.data as Record<string, unknown>;
  }
  return read;
}

async function call(route: RouteContract, input: Input = {}): Promise<unknown> {
  api.sent.push({ id: route.id, method: route.method, path: route.path, input });
  if (route.id === "searchJobsTable") api.asked.push(input.body ?? {});
  const read = readInput(route, input);
  if (!read) return failed("validation_failed");
  const held = waiting.get(route.id);
  waiting.delete(route.id);
  const late = await held;
  if (late) return late;
  const refused = refusal(route, read);
  if (refused) return refused;
  const code = world.fails[route.id];
  if (code) return failed(code);
  const answer = (await (route.id === "searchJobsTable"
    ? api.table(read.body ?? {})
    : (api.answers[route.id]?.(read) ?? failed("not_found")))) as Answer;
  if (!answer.ok || !route.response.schema) return answer;
  const parsed = route.response.schema.safeParse(answer.value);
  if (parsed.success) return ok(parsed.data);
  drift.push(`${route.id} answered wrongly: ${parsed.error.message}`);
  return failed("internal");
}
export const fakeApi = { getApi: () => ({ call }) };

type Filters = {
  businessId?: string;
  customerId?: string;
  techIds?: string[];
  statuses?: string[];
  from?: string;
  to?: string;
};
const found = (filters: Filters) =>
  world.jobs.filter(
    (row) =>
      row.businessId === filters.businessId &&
      (!filters.customerId || row.customerId === filters.customerId) &&
      (!filters.techIds || (row.techId !== null && filters.techIds.includes(row.techId))) &&
      (!filters.statuses || filters.statuses.includes(row.status)) &&
      (!filters.from || Date.parse(row.start) >= Date.parse(filters.from)) &&
      (!filters.to || Date.parse(row.start) < Date.parse(filters.to)),
  );
const newestFirst = (rows: FakeJob[]) =>
  [...rows].sort((one, other) => Date.parse(other.start) - Date.parse(one.start));
const paid = (rows: JobsTableRow[]) =>
  rows.reduce((sum, row) => sum + (row.status === "done" ? (row.amountCents ?? 0) : 0), 0);

function searchJobs({ body = {} }: Input) {
  const all = newestFirst(found(body));
  const start = Number(body.cursor ?? 0);
  const end = start + Number(body.limit);
  return ok({
    // Every row has notes, null when there are none (B580).
    items: all.slice(start, end).map((row) => ({ ...row, notes: row.notes ?? null })),
    nextCursor: end < all.length ? String(end) : null,
    totals:
      all.length > 0
        ? [
            {
              businessId: body.businessId,
              jobs: all.length,
              amountCents: paid(all),
              unpaidCents: 0,
            },
          ]
        : [],
  });
}

/** The whole customer, as getCustomer and editCustomer answer it. */
const cardOf = (one: Person) =>
  ok({
    customer: {
      email: null,
      properties: [],
      ...one,
      pastJobCount: 0,
      spentCents: 0,
      lastJob: null,
      createdAt: "2026-03-10T16:00:00.000Z",
    },
  });

/** Null: nothing; 0: a job with no price yet. */
function owedBy(jobs: readonly FakeJob[]): number | null {
  const owed = jobs.filter((job) => job.status === "done" && job.paymentMethod === null);
  return owed.length > 0 ? owed.reduce((sum, job) => sum + (job.amountCents ?? 0), 0) : null;
}

/** Only what the tests pick. */
const fitsFilters = (
  one: { pastJobCount: number; owesCents: number | null; lastAddress: string | null },
  { jobCount, standing, cities }: CustomerFilters = {},
) =>
  one.pastJobCount >= (jobCount?.from ?? 0) &&
  one.pastJobCount <= (jobCount?.to ?? Number.POSITIVE_INFINITY) &&
  (!standing?.includes("not_paid") || one.owesCents !== null) &&
  (!cities || cities.some((city) => one.lastAddress?.includes(city)));

function searchCustomers({ body = {} }: Input) {
  const items = world.customers
    .filter((one) => one.businessId === body.businessId)
    .map((one) => {
      const jobs = newestFirst(found({ businessId: one.businessId, customerId: one.id }));
      const last = jobs[0];
      return {
        ...one,
        pastJobCount: jobs.length,
        spentCents: paid(jobs),
        lastJob: last ? { start: last.start, jobType: last.jobType.name } : null,
        owesCents: owedBy(jobs),
      };
    })
    .filter((one) => fitsFilters(one, body.filters as CustomerFilters | undefined))
    .sort((one, other) =>
      body.order === "name" ? (one.name ?? "").localeCompare(other.name ?? "") : 0,
    );
  return ok({ items, nextCursor: null, total: items.length });
}

const jobOf = (input: Input) => world.jobs.find((row) => row.id === input.params?.jobId);

/** Changes a job as the API would, so every later read says it. */
function change(input: Input, parts: Partial<JobsTableRow>) {
  world.jobs = world.jobs.map((row) =>
    row.id === input.params?.jobId ? { ...row, ...parts } : row,
  );
}

function getJobDetail(input: Input) {
  const row = jobOf(input);
  if (!row) return failed("not_found");
  const who = world.customers.find((one) => one.id === row.customerId);
  const detail = detailOf(row);
  const mayLook = auth.businesses[row.businessId]?.includes("customer.view");
  return ok({
    job: {
      ...detail,
      customer: mayLook
        ? { ...detail.customer, ...(who && { phone: who.phone }), notes: null }
        : null,
    },
  });
}

const DANI_AFTER_CLOSE = -7_611;
function closeJob(input: Input) {
  const amountCents = Number(input.body?.amountCents);
  change(input, {
    status: "done",
    closedAt: "2026-12-22T20:10:00.000Z",
    amountCents,
    paymentMethod: "cash",
    quotedPriceCents: null,
  });
  for (const one of world.balances[A] ?? []) {
    if (one.techId === DANI) one.balanceCents += DANI_AFTER_CLOSE;
  }
  return closed(input);
}

const theJob = (input: Input, parts: object = {}) => ({
  ...(closed(input).value as { job: object }).job,
  ...parts,
});

function setMember(input: Input, parts: Partial<TeamMember>) {
  const { businessId, userId } = input.body as { businessId: string; userId: string };
  world.members[businessId] = (world.members[businessId] ?? []).map((one) =>
    one.userId === userId ? { ...one, ...parts } : one,
  );
  return { businessId, userId };
}

const teamCare = {
  listTimeOff: ({ query }: Input) =>
    ok({ timeOff: world.timeOff.filter((one) => one.lastDay >= String(query?.from)) }),
  addTimeOff: ({ body }: Input) => {
    const days = body as TimeOff;
    const overlaps = world.timeOff.some(
      (one) =>
        one.userId === days.userId && one.firstDay <= days.lastDay && days.firstDay <= one.lastDay,
    );
    if (overlaps) return failed("time_off_overlaps");
    world.timeOff = [...world.timeOff, days];
    return ok({ timeOff: days });
  },
  removeTimeOff: ({ params }: Input) => {
    world.timeOff = world.timeOff.filter((one) => one.id !== params?.timeOffId);
    return ok({ timeOffId: params?.timeOffId });
  },
  setMemberNotes: (input: Input) => {
    const notes = String(input.body?.notes).trim() || null;
    return ok({ member: { ...setMember(input, { notes }), notes } });
  },
};

/** Call after `setUp` of jobs-page.fake: Sarah with four jobs, James, Dani and Mike in business A. */
export function fillWorld() {
  drift.length = 0;
  waiting.clear();
  world.fails = {};
  world.timeOff = [];
  world.customers = [
    customer(),
    customer({
      id: JAMES,
      name: "James Carter",
      phone: "+15125550123",
      lastAddress: "23 Pine Rd",
    }),
  ];
  world.jobs = designJobs();
  world.kept = [];
  world.members = { [A]: [avi(), member(), mike()], [B]: [avi()] };
  world.balances = {
    [A]: [
      { techId: DANI, techName: "Dani Reyes", balanceCents: -41_245, jobs: 4, settledAt: null },
    ],
  };
  auth.businesses = { [A]: EVERY };
  auth.userId = ME;
  fillInvites();

  const newJob = defaults();
  closeAnswers();
  Object.assign(api.answers, {
    listJobTypes: newJob.listJobTypes,
    lookupCustomer: newJob.lookupCustomer,
    suggestAddresses: newJob.suggestAddresses,
    createJob: newJob.createJob,
    sendOffers: newJob.sendOffers,
    getBoard: newJob.getBoard,
    getFreeTechs: techsAnswer(tech(DANI, "Dani"), tech(MIKE, "Mike")),
    getCalendar: ({ query }: Input) =>
      ok({
        timeZone: CHICAGO,
        from: query?.from,
        days: 1,
        techs: [
          { id: DANI, name: "Dani Reyes" },
          { id: MIKE, name: "Mike Tan" },
        ],
        jobs: [],
      }),
    searchCustomers,
    listCustomerFilterChoices: () =>
      ok({
        jobTypes: [{ id: LOCKOUT_TYPE, name: "House lockout" }],
        cities: ["Austin", "Round Rock"],
        techs: [
          { id: DANI, name: "Dani Reyes" },
          { id: ME, name: "Avi Levi" },
        ],
      }),
    listSavedCustomerFilters: () => ok({ savedFilters: world.kept }),
    saveCustomerFilters: ({ body }: Input) => {
      const mix = body as Omit<SavedCustomerFilter, "id" | "updatedAt">;
      const savedFilter = { id: uuidv7(), ...mix, updatedAt: "2026-12-22T20:10:00.000Z" };
      world.kept = [...world.kept, savedFilter];
      return ok({ savedFilter });
    },
    getCustomer: ({ params, query }: Input) => {
      const one = world.customers.find(
        (each) => each.id === params?.customerId && each.businessId === query?.businessId,
      );
      return one ? cardOf(one) : failed("not_found");
    },
    editCustomer: ({ params, body }: Input) => {
      const one = world.customers.find((each) => each.id === params?.customerId);
      if (!one) return failed("not_found");
      // The owner's own email has no "Added by" (B596).
      const typed = body && "email" in body ? { emailAddedBy: null } : {};
      return cardOf(Object.assign(one, body, typed));
    },
    searchJobs,
    getJobDetail,
    closeJob,
    correctJobAmount: (input: Input) => {
      change(input, { amountCents: Number(input.body?.amountCents) });
      return ok({ ...(closed(input).value as object), correctionCents: 0 });
    },
    cancelJob: (input: Input) => {
      change(input, { status: "canceled", quotedPriceCents: null });
      return ok({ job: theJob(input, { status: "canceled" }), techNotified: false });
    },
    assignJob: (input: Input) => {
      change(input, { status: "accepted", techId: DANI, techName: "Dani Reyes" });
      return ok({ job: theJob(input, { status: "accepted" }), techNotified: true });
    },
    previewJobPercent: sharePreview,
    previewJobCorrection: (input: Input) => {
      const money = moneyPreview();
      const amountCents = jobOf(input)?.amountCents ?? money.now.amountCents;
      return ok({ preview: { ...money, now: { ...money.now, amountCents } } });
    },
    listMembers: ({ query }: Input) =>
      ok({ members: world.members[String(query?.businessId)] ?? [] }),
    ...inviteAnswers((businessId) => world.members[businessId] ?? []),
    listMyBusinesses: () =>
      ok({
        businesses: Object.keys(auth.businesses).map((id) => ({
          id,
          name: inviteWorld.names[id] ?? "Another business",
          owner: auth.businesses[id]?.includes("team.manage") === true,
          features: [],
        })),
      }),
    ...teamCare,
    listPastMembers: () => ok({ pastMembers: [] }),
    getBusinessSplit: ({ params }: Input) =>
      ok({ split: { businessId: params?.businessId, defaultTechPercent: inviteWorld.split } }),
    listBalances: ({ query }: Input) =>
      ok({ balances: world.balances[String(query?.businessId)] ?? [] }),
    listSettlements: () => ok({ items: [], nextCursor: null }),
    listLedgerEntries: () => ok({ items: [], nextCursor: null }),
    listFixRequests: () => ok({ items: [], nextCursor: null }),
    setMemberPercent: (input: Input) => {
      const techPercent = input.body?.techPercent as unknown as number | null;
      const percentInUse = techPercent ?? 35;
      const ids = setMember(input, { techPercent, percentInUse });
      return ok({ member: { ...ids, techPercent, percentInUse } });
    },
    disableMember: (input: Input) =>
      ok({ member: { ...setMember(input, { active: false }), active: false } }),
    enableMember: (input: Input) =>
      ok({ member: { ...setMember(input, { active: true }), active: true } }),
    eraseMember: (input: Input) => {
      const { businessId, userId } = input.body as { businessId: string; userId: string };
      world.members[businessId] = (world.members[businessId] ?? []).filter(
        (one) => one.userId !== userId,
      );
      return ok({ member: { businessId, userId, erasedAt: "2026-12-22T20:10:00.000Z" } });
    },
  });
  api.table = (body) => {
    const today = newestFirst(found(body)).reverse();
    return ok(tablePage(today));
  };
}

/** Business B, with its own customer. */
export const paulaOfB = () =>
  customer({
    id: uuidv7(),
    businessId: B,
    name: "Paula Stone",
    phone: "+13055550111",
    lastAddress: "9 Bay Rd",
  });
