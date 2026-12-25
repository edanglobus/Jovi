// Data and a fake API for the Business settings tests (B476), and the doors its hooks reach.
//
// What the tests expect the code to give (plain data; the screens only draw it):
//   business.ts  businessRows(businesses, mine | undefined) -> { businessId, name, line, href }[]
//                (`name` is also the row's avatar)
//   hooks/use-business.ts  useBusiness(businessId) -> { view, pull(), retry() }
//     view: { kind: "refused", text }
//         | { kind: "ready", title, parts: { title, rows: { label, value: string | null,
//             href: string | null }[] }[], offline: string | null, retry: string | null }
//   hooks/use-edit.ts  useBusinessEdit(businessId, "contact" | "address" | "reviews" | "share" |
//                      "time-zone") -> { view, set(values), step(1 | -1), save() }
//     view: { kind: "refused", text }
//         | { kind: "ready", values, errors: Record<field, string>, problem: string | null,
//             locked: boolean, ...the page's own parts }
//     values: contact { name, phone } · address { street, unit, city, region, postalCode } ·
//       reviews { search, googlePlace } · share { percent: string } · time-zone { timeZone }
//     address: why · reviews: cards { placeId, name, picked }[], searchLine ·
//     share: intro, note, example: { title, bar: { key: "parts" | "tech" | "business" }[],
//       lines: { label, amount }[] } | null · time-zone: zones { timeZone, picked }[]
//     A save that worked calls router.back().
import {
  type ApiResult,
  type BusinessDetails,
  type GooglePlace,
  type JobType,
  type JobTypePercent,
  type RouteContract,
  type TeamMember,
  valueOrThrow,
} from "@jovi/shared";

export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const B = "0193b6a0-7c00-7000-8000-00000000000b";
/** 10:00 on Tuesday Dec 22, 2026 in Chicago. */
export const NOW = new Date("2026-12-22T16:00:00.000Z");
export const NAME = "Bright Home Services";
export const OWNER = ["business.manage", "team.manage", "job.create", "job.view_all"];
export const TECH = ["job.accept", "balance.view_own"];
export const REFUSED_WORDS = "The owner manages this business";

export const PLACE: GooglePlace = {
  placeId: "ChIJ_bright_home",
  name: "Bright Home Services",
  address: "1910 Greenville Ave, Dallas",
};
export const place = (n: number): GooglePlace => ({
  placeId: `ChIJ_place_${n}`,
  name: `Place ${n}`,
  address: `${n} Main St`,
});

export const details = (id: string, parts: Partial<BusinessDetails> = {}): BusinessDetails => ({
  id,
  name: id === A ? NAME : "Second Shop",
  phone: "+15125550142",
  address: {
    street: "1910 Greenville Ave",
    unit: null,
    city: "Dallas",
    region: "TX",
    postalCode: "75206",
    country: "US",
  },
  timeZone: "America/Chicago",
  googlePlace: PLACE,
  settleUp: { weekday: 5, nextOn: "2026-12-25" },
  ...parts,
});

export const member = (name: string, parts: Partial<TeamMember> = {}): TeamMember => ({
  userId: `0193b6a0-7c00-7000-8000-${[...name]
    .map((c) => c.charCodeAt(0).toString(16))
    .join("")
    .padStart(12, "0")
    .slice(-12)}`,
  name,
  phone: null,
  roleKey: "technician",
  roleName: "Technician",
  manages: false,
  takesJobs: true,
  active: true,
  techPercent: null,
  percentInUse: parts.techPercent ?? 35,
  openJobs: 0,
  loginEmail: null,
  notes: null,
  ...parts,
});
export const ownerMember = (parts: Partial<TeamMember> = {}) =>
  member("Marcus", { manages: true, roleKey: "owner", roleName: "Owner", ...parts });

const five = [1, 2, 3, 4, 5];
const jobTypeId = (n: number) => `0193b6a0-7c00-7000-8000-0000000000a${n}`;

interface Data {
  details: Record<string, BusinessDetails>;
  split: number;
  members: TeamMember[];
  places: GooglePlace[];
}
export interface Sent {
  id: string;
  input: {
    params?: { businessId?: string };
    query?: { businessId?: string };
    body?: Record<string, unknown>;
  };
}

/** What the next render and call see. `reset()` before each test. */
export const world = {
  data: {} as Data,
  sent: [] as Sent[],
  /** A route id that answers with this until removed. */
  answers: {} as Record<string, ApiResult<unknown>>,
  /** A route id whose answer waits for `release`. */
  holds: {} as Record<string, Promise<void>>,
  businesses: {} as Record<string, string[]>,
  names: undefined as { id: string; name: string }[] | undefined,
};

export function reset(businesses: Record<string, string[]> = { [A]: OWNER }) {
  Object.assign(world, {
    businesses,
    sent: [],
    answers: {},
    holds: {},
    names: [
      { id: A, name: NAME },
      { id: B, name: "Second Shop" },
    ],
    data: {
      details: { [A]: details(A), [B]: details(B) },
      split: 35,
      members: [
        ownerMember(),
        member("Dani"),
        member("Mike"),
        member("Carlos"),
        member("Old Tom", { active: false }),
      ],
      places: [1, 2, 3, 4, 5].map(place),
    },
  });
}

export const failure = (status: number | undefined, code: string, path?: string) =>
  ({
    ok: false,
    ...(status === undefined ? {} : { status }),
    error: { code, message: code, ...(path ? { details: [{ path, message: code }] } : {}) },
  }) as ApiResult<unknown>;
export const OFFLINE = failure(undefined, "service_unavailable");
export const SERVER_ERROR = failure(500, "internal_error");

export function hold(routeId: string): () => void {
  let release: () => void = () => undefined;
  world.holds[routeId] = new Promise<void>((resolve) => {
    release = resolve;
  });
  return () => release();
}

export const asked = (id: string) => world.sent.filter((one) => one.id === id);
export const bodies = (id: string) => asked(id).map((one) => one.input.body);

function answer(routeId: string, input: Sent["input"]): unknown {
  const businessId =
    input.params?.businessId ??
    input.query?.businessId ??
    (input.body?.businessId as string | undefined) ??
    A;
  const { data } = world;
  const business = data.details[businessId] ?? details(businessId);
  switch (routeId) {
    case "getBusinessDetails":
      return { business };
    case "updateBusinessDetails": {
      const { settleUpWeekday, ...change } = input.body as Record<string, unknown>;
      const settleUp =
        typeof settleUpWeekday === "number"
          ? { weekday: settleUpWeekday, nextOn: "2026-12-28" }
          : business.settleUp;
      data.details[businessId] = { ...business, ...change, settleUp } as BusinessDetails;
      return { business: data.details[businessId] };
    }
    case "getBusinessSplit":
      return { split: { businessId, defaultTechPercent: data.split } };
    case "setBusinessSplit":
      data.split = input.body?.defaultTechPercent as number;
      return { split: { businessId, defaultTechPercent: data.split } };
    case "listMembers":
      return { members: data.members };
    case "listInvites":
      return { invites: [] };
    case "listMyBusinesses":
      return { businesses: world.names ?? [] };
    case "listJobTypes":
      return {
        jobTypes: five.map(
          (n) => ({ id: jobTypeId(n), name: `Type ${n}`, businessId }) as unknown as JobType,
        ),
      };
    case "listJobTypePercents":
      return {
        percents: five.map(
          (n): JobTypePercent => ({
            jobTypeId: jobTypeId(n),
            name: `Type ${n}`,
            techPercent: null,
          }),
        ),
      };
    case "suggestBusinessPlaces":
      return { suggestions: data.places };
    default:
      throw new Error(`the fake has no ${routeId}`);
  }
}

async function call(route: RouteContract, input: Sent["input"] = {}): Promise<ApiResult<unknown>> {
  world.sent.push({ id: route.id, input });
  // As the real client: what the contract refuses never leaves.
  if (route.body && !route.body.safeParse(input.body).success) {
    return failure(undefined, "validation_failed");
  }
  await world.holds[route.id];
  return world.answers[route.id] ?? { ok: true, value: answer(route.id, input) };
}

export const auth = {
  api: { call },
  valueOrThrow,
  useSignedIn: () => ({ userId: "user-marcus", businesses: world.businesses }),
};
export const shell = {
  useAppActive: () => true,
  useBusinessNames: () => world.names,
  useBusinessName: (_userId: string, businessId: string) =>
    world.names?.find((one) => one.id === businessId)?.name ?? null,
};
let made = 0;
export const crypto = {
  randomUUID: () => `0193b6a0-7c00-7000-8000-${String(++made).padStart(12, "0")}`,
};
