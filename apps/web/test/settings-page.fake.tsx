// The web Settings pages (B474) in happy-dom: a fake API that keeps two businesses, a fake signed in
// person, and ways to find and press things. Never shipped. A test file mocks the api, the auth door
// and the config with `fakeApi`, `fakeAuth` and `fakeConfig` from here, and passes the pages in.
// Assumed markup: a row is `role="group"` named by its title (`aria-label` or `aria-labelledby`);
// the three lists have headings; Edit, Add, Save, Cancel, Try again are buttons in their row; a wrong
// field has `aria-invalid="true"` and its line by `aria-describedby`; time zone and day are `<select>`s
// whose values are the API's; the preview is `aria-hidden="true"` and not drawn under 900 px.
import {
  addJobType,
  archiveJobType,
  type BusinessDetails,
  type BusinessLogo,
  editJobType,
  getMyLogin,
  type JobType,
  listJobTypePercents,
  listJobTypes,
  MAX_JOB_TYPES,
  type PendingInvite,
  type RouteContract,
  setJobTypePercent,
  type TeamMember,
} from "@jovi/shared";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { vi } from "vitest";

export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const B = "0193b6a0-7c00-7000-8000-00000000000b";
export const OWNER = ["business.manage", "team.manage", "job.view_all"];
/** Tuesday 2026-12-22, 9 AM in Chicago, the day in the picture. */
export const NOW = "2026-12-22T15:00:00.000Z";

type Body = Record<string, unknown>;
export type Input = {
  params?: { businessId?: string; jobTypeId?: string };
  query?: Body;
  body?: Body;
  idempotencyKey?: string;
};
type Failure = {
  ok: false;
  status?: number;
  error: { code: string; message: string; details?: { path: string; message: string }[] };
};
type Answer = { ok: true; value: unknown } | Failure;

const ok = (value: unknown): Answer => ({ ok: true, value });
export const failed = (
  code: string,
  status: number,
  details?: { path: string; message: string }[],
): Failure => ({
  ok: false,
  status,
  error: { code, message: code, ...(details ? { details } : {}) },
});
export const noConnection: Failure = {
  ok: false,
  error: { code: "service_unavailable", message: "Can't reach the API" },
};

/** The business of the picture, with everything set. */
export const business = (parts: Partial<BusinessDetails> = {}): BusinessDetails => ({
  id: A,
  name: "Bright Home Services",
  phone: "+12145550142",
  address: {
    street: "1910 Greenville Ave",
    unit: null,
    city: "Dallas",
    region: "TX",
    postalCode: "75206",
    country: "US",
  },
  timeZone: "America/Chicago",
  googlePlace: {
    placeId: "ChIJbright-home_1",
    name: "Bright Home Services, Dallas",
    address: "1910 Greenville Ave, Dallas, TX",
  },
  settleUp: { weekday: 5, nextOn: "2026-12-25" },
  ...parts,
});

let people = 0;
/** An active tech who follows the default share. */
export function tech(name: string | null, parts: Partial<TeamMember> = {}): TeamMember {
  people += 1;
  return {
    userId: `0193b6a0-7c00-7000-8000-${String(people).padStart(12, "0")}`,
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
  };
}
export const owner = (parts: Partial<TeamMember> = {}) =>
  tech("Marcus Reed", { roleKey: "owner", roleName: "Owner", manages: true, ...parts });

export const invite = (parts: Partial<PendingInvite> = {}): PendingInvite => ({
  id: "0193b6a0-7c00-7000-8000-0000000000e1",
  name: "Sam",
  phone: "+12145550177",
  email: null,
  channel: null,
  techPercent: 35,
  sentAt: "2026-12-21T15:00:00.000Z",
  expiresAt: "2026-12-28T15:00:00.000Z",
  expired: false,
  ...parts,
});

const teamOfPicture = () => [
  owner(),
  tech("Carlos", { techPercent: 40 }),
  tech("Dani"),
  tech("Mike"),
];

const logo: BusinessLogo = {
  id: "0193b6a0-7c00-7000-8000-0000000000d1",
  fileName: "bright-home-logo.png",
  mimeType: "image/png",
  sizeBytes: 84 * 1024,
  addedAt: "2026-12-21T14:00:00.000Z",
  url: "https://abc.supabase.co/storage/v1/object/sign/logos/bright?token=read",
  expiresAt: "2026-12-22T16:00:00.000Z",
};

/** A live job type, as `listJobTypes` answers it. */
export function jobType(name: string, parts: Partial<JobType> = {}): JobType {
  people += 1;
  return {
    id: `0193b6a0-7c00-7000-8000-${String(people).padStart(12, "0")}`,
    key: name.toLowerCase().replace(/\W+/g, "_"),
    name,
    icon: "key",
    durationMinutes: 45,
    priceMinCents: null,
    priceMaxCents: null,
    fields: [],
    ...parts,
  };
}
const jobTypesOfPicture = () => [
  jobType("Water heater", { priceMinCents: 12_000, priceMaxCents: 25_000 }),
  jobType("Drain cleaning", { priceMinCents: 9_500, priceMaxCents: 15_000 }),
  jobType("Faucet repair"),
];

const newWorld = () => ({
  /** Live job types by business, in the API's order. */
  jobTypes: { [A]: jobTypesOfPicture(), [B]: [jobType("Beta lock change")] } as Record<
    string,
    JobType[]
  >,
  /** Own tech share by job type id; none = the default. */
  shares: {} as Record<string, number>,
  /** Job types jobs use: an edit answers a new id. */
  inUse: new Set<string>(),
  /** Adds that were saved, by Idempotency-Key. */
  added: new Map<string, { body: string; jobType: JobType }>(),
  /** Routes that do the work once and lose the answer. */
  lost: new Set<string>(),
  /** What the API keeps, by business. */
  details: {
    [A]: business(),
    [B]: business({ id: B, name: "Beta Doors", phone: "+12145550199" }),
  } as Record<string, BusinessDetails>,
  logo: logo as BusinessLogo | null,
  percent: 35,
  members: teamOfPicture(),
  invites: [invite()],
  places: [] as { placeId: string; name: string; address: string | null }[],
  /** The next settle-up date the API works out after a change. */
  nextOn: "2026-12-25",
  /** What a route answers instead of the work, until deleted. */
  failing: {} as Record<string, Answer>,
  holds: {} as Record<string, Promise<void>>,
  /** Every call, in order. */
  calls: [] as { id: string; input: Input }[],
});
export let world = newWorld();

export const auth = { businesses: {} as Record<string, readonly string[]> };

function update(id: string, body: Body): Answer {
  const { settleUpWeekday, ...rest } = body as { settleUpWeekday?: number };
  const saved = world.details[id];
  if (!saved) return failed("not_found", 404);
  const weekday = settleUpWeekday ?? saved.settleUp.weekday;
  world.details[id] = {
    ...saved,
    ...(rest as Partial<BusinessDetails>),
    settleUp: { weekday, nextOn: world.nextOn },
  };
  // B487: null clears the rate, and a cleared one is left out of the answer.
  if (body.taxBasisPoints === null) delete world.details[id].taxBasisPoints;
  return ok({ business: world.details[id] });
}

const split = (businessId: string) =>
  ok({ split: { businessId, defaultTechPercent: world.percent } });

const liveOf = (businessId: string) => world.jobTypes[businessId] ?? [];
const nameTaken = (businessId: string, name: unknown, self?: string) =>
  liveOf(businessId).some(
    (one) => one.id !== self && one.name.toLowerCase() === String(name).toLowerCase(),
  );
const percentOf = ({ id, name }: JobType) => ({
  jobTypeId: id,
  name,
  techPercent: world.shares[id] ?? null,
});

/** As the API: a new question gets a key. */
const withKeys = ({ fields, ...rest }: Body): Body => ({
  ...rest,
  ...(Array.isArray(fields) && {
    fields: fields.map((one, at) => ({ key: `new_${at}`, ...one })),
  }),
});

function add(businessId: string, body: Body, input: Input): Answer {
  const key = input.idempotencyKey ?? "";
  const before = world.added.get(key);
  if (before) {
    return before.body === JSON.stringify(body)
      ? ok({ jobType: before.jobType })
      : failed("idempotency_key_reused", 409);
  }
  if (nameTaken(businessId, body.name)) return failed("job_type_name_taken", 409);
  if (liveOf(businessId).length >= MAX_JOB_TYPES) return failed("job_types_full", 409);
  const { businessId: _, ...fields } = withKeys(body);
  const made = jobType(String(body.name), fields as Partial<JobType>);
  world.jobTypes[businessId] = [...liveOf(businessId), made];
  world.added.set(key, { body: JSON.stringify(body), jobType: made });
  return ok({ jobType: made });
}

function editType(businessId: string, body: Body, input: Input): Answer {
  const id = String(input.params?.jobTypeId);
  const saved = liveOf(businessId).find((one) => one.id === id);
  if (!saved) return failed("not_found", 404);
  if (body.name !== undefined && nameTaken(businessId, body.name, id)) {
    return failed("job_type_name_taken", 409);
  }
  const { businessId: _, ...changes } = withKeys(body);
  const next = { ...saved, ...(changes as Partial<JobType>) };
  if (world.inUse.has(id)) {
    next.id = jobType(next.name).id;
    const share = world.shares[id];
    if (share !== undefined) world.shares[next.id] = share;
  }
  world.jobTypes[businessId] = liveOf(businessId).map((one) => (one.id === id ? next : one));
  return ok({ jobType: next });
}

function setShare(businessId: string, body: Body, input: Input): Answer {
  const saved = liveOf(businessId).find((one) => one.id === input.params?.jobTypeId);
  if (!saved) return failed("not_found", 404);
  if (body.techPercent === null) delete world.shares[saved.id];
  else world.shares[saved.id] = Number(body.techPercent);
  return ok({ percent: percentOf(saved) });
}

function archive(businessId: string, _body: Body, input: Input): Answer {
  const id = input.params?.jobTypeId;
  if (!liveOf(businessId).some((one) => one.id === id)) return failed("not_found", 404);
  world.jobTypes[businessId] = liveOf(businessId).filter((one) => one.id !== id);
  return ok({ archivedAt: NOW });
}

const work: Record<string, (id: string, body: Body, input: Input) => Answer> = {
  listJobTypes: (id) => ok({ jobTypes: liveOf(id) }),
  listJobTypePercents: (id) => ok({ percents: liveOf(id).map(percentOf) }),
  addJobType: add,
  editJobType: editType,
  setJobTypePercent: setShare,
  archiveJobType: archive,
  getBusinessDetails: (id) => ok({ business: world.details[id] }),
  updateBusinessDetails: update,
  getBusinessLogo: () => ok({ logo: world.logo }),
  removeBusinessLogo: () => {
    world.logo = null;
    return ok(undefined);
  },
  suggestBusinessPlaces: () => ok({ suggestions: world.places }),
  getBusinessSplit: split,
  setBusinessSplit: (id, body) => {
    world.percent = Number(body.defaultTechPercent);
    return split(id);
  },
  listMembers: () => ok({ members: world.members }),
  listInvites: () => ok({ invites: world.invites }),
  listMyBusinesses: () =>
    ok({
      businesses: Object.values(world.details).map(({ id, name }) => ({
        id,
        name,
        owner: true,
        features: [],
      })),
    }),
  [getMyLogin.id]: () => ok({ email: "marcus@example.com", username: "marcus" }),
};

/** Their answers are checked against the contract, so the fake can't drift from it. */
const CHECKED: string[] = [
  listJobTypes,
  listJobTypePercents,
  addJobType,
  editJobType,
  setJobTypePercent,
  archiveJobType,
].map((route) => route.id);

/** As the real client: a body the contract refuses never leaves. */
async function call(route: RouteContract, input: Input): Promise<Answer> {
  world.calls.push({ id: route.id, input });
  await world.holds[route.id];
  const failure = world.failing[route.id];
  if (failure) return failure;
  const body = route.body?.safeParse(input.body);
  if (body && !body.success) return failed("validation_failed", 400);
  const id = String(
    input.params?.businessId ?? input.query?.businessId ?? input.body?.businessId ?? "",
  );
  const answer =
    work[route.id]?.(id, (body?.data ?? {}) as Body, input) ?? failed("not_found", 404);
  if (answer.ok && CHECKED.includes(route.id)) route.response.schema?.parse(answer.value);
  return world.lost.delete(route.id) ? noConnection : answer;
}

export const fakeApi = { getApi: () => ({ call }) };
export const fakeAuth = {
  useBusinesses: () => auth.businesses,
  useUserId: () => "user-marcus",
  getWebAuth: () => ({ sessionRun: { current: () => 0, subscribe: () => () => undefined } }),
  logOut: async () => undefined,
};
export const fakeConfig = {
  getConfig: () => ({ EXPO_PUBLIC_APP_ENV: "local", EXPO_PUBLIC_API_URL: "https://api.test" }),
};

export const callsOf = (id: string) =>
  world.calls.filter((one) => one.id === id).map((one) => one.input);
/** Every call that changes something. */
export const writes = () =>
  world.calls.filter((one) => /^(add|edit|archive|update|set|start|finish|remove)/.test(one.id));

/** The route's answers wait until the returned function runs. */
export function hold(id: string) {
  let release: () => void = () => undefined;
  world.holds[id] = new Promise<void>((resolve) => {
    release = resolve;
  });
  return async () => {
    delete world.holds[id];
    release();
    await settle();
  };
}

let host: HTMLElement;
let root: Root;

export async function wait(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
/** 50 ms: a panel leaves the page two frames after it closes. */
export async function settle() {
  for (let i = 0; i < 5; i += 1) await wait(10);
}

export function setWindowWidth(width: number) {
  const { happyDOM } = window as unknown as {
    happyDOM: { setViewport: (size: { width: number }) => void };
  };
  act(() => {
    // happy-dom misses the first change of a query that already matched; a resize syncs it.
    window.dispatchEvent(new Event("resize"));
    happyDOM.setViewport({ width });
  });
}

/** Call in `beforeEach`: the picture's business, its owner, a wide window. */
export function setUp() {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  vi.stubGlobal("__BUILD_COMMIT__", "a1b2c3d");
  world = newWorld();
  auth.businesses = { [A]: OWNER };
  setWindowWidth(1440);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
}

/** Call in `afterEach`. */
export function tearDown() {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
}

type Pages = Record<"SettingsPage" | "AccountPage" | "HelpPage", () => ReactNode> & {
  JobTypesPage?: () => ReactNode;
};

/** Stands for the shell's sidebar: the same read, kept 5 minutes. */
function SidebarName() {
  const { data } = useQuery({
    queryKey: ["shell", "businesses"],
    queryFn: async () => work.listMyBusinesses?.("", {}, {}),
    staleTime: 5 * 60 * 1000,
  });
  const { businesses } = (data?.ok ? data.value : { businesses: [] }) as {
    businesses: { id: string; name: string }[];
  };
  return <aside>{businesses.find((one) => one.id === A)?.name}</aside>;
}
export const sidebar = () => words(document.querySelector("aside"));

/** Opens a Settings page by its path, on a router that knows them all. Returns the page's cache. */
export async function open(
  pages: Pages,
  path = "/settings",
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) {
  const rootRoute = createRootRoute();
  const at = (to: string, component: () => ReactNode) =>
    createRoute({ getParentRoute: () => rootRoute, path: to, component });
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      at("/settings", pages.SettingsPage),
      at("/settings/account", pages.AccountPage),
      at("/settings/help", pages.HelpPage),
      ...(pages.JobTypesPage ? [at("/settings/job-types", pages.JobTypesPage)] : []),
    ]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <SidebarName />
        <RouterProvider router={router as never} />
      </QueryClientProvider>,
    ),
  );
  await settle();
  return client;
}

export const words = (node: Element | null | undefined) =>
  node?.textContent?.replace(/\s+/g, " ").trim() ?? "";
export const shown = () => words(document.body);

const nameOf = (one: Element) => {
  const by = one.getAttribute("aria-labelledby");
  if (!by) return one.getAttribute("aria-label") ?? "";
  return by
    .split(/\s+/)
    .map((id) => words(document.getElementById(id)))
    .join(" ");
};
export const findRow = (title: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="group"]')].find(
    (one) => nameOf(one) === title,
  );
export function row(title: string): HTMLElement {
  const found = findRow(title);
  if (!found) throw new Error(`no row ${title}`);
  return found;
}
/** What the row says. */
export const says = (title: string) => words(row(title));

/** Each list as [heading, its row titles], top to bottom. */
export function lists() {
  const found: [string, string[]][] = [];
  for (const one of document.querySelectorAll('h2, h3, [role="group"]')) {
    if (one.getAttribute("role") === "group") found.at(-1)?.[1].push(nameOf(one));
    else found.push([words(one), []]);
  }
  return found.filter(([, rows]) => rows.length > 0);
}

export const named = (scope: ParentNode | null | undefined, name: string) =>
  [...(scope?.querySelectorAll<HTMLElement>("button, a") ?? [])].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
export const inRow = (title: string, name: string) => named(row(title), name);
/** True when the row is open: it has its own Save and Cancel. */
export const isOpen = (title: string) =>
  inRow(title, "Save") !== undefined && inRow(title, "Cancel") !== undefined;

/** The row's one text field, or the one with this label. */
export function field(title: string, label?: string): HTMLInputElement {
  const scope = row(title);
  const labeled = [...scope.querySelectorAll("label")].find(
    (one) => label !== undefined && words(one).startsWith(label),
  );
  const found =
    label === undefined
      ? scope.querySelector('input:not([type="radio"]):not([type="file"])')
      : (labeled?.querySelector("input") ??
        (labeled?.htmlFor ? document.getElementById(labeled.htmlFor) : null));
  if (!(found instanceof HTMLInputElement)) throw new Error(`no field ${label ?? ""} in ${title}`);
  return found;
}
export function list(title: string): HTMLSelectElement {
  const found = row(title).querySelector("select");
  if (!found) throw new Error(`no list in ${title}`);
  return found;
}
/** The line under a wrong field, "" when the field is right. */
export const lineUnder = (input: HTMLInputElement) =>
  input.getAttribute("aria-invalid") === "true"
    ? (input.getAttribute("aria-describedby") ?? "")
        .split(/\s+/)
        .map((id) => words(document.getElementById(id)))
        .join(" ")
        .trim()
    : "";

export async function press(target: HTMLElement | null | undefined) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}
export const edit = (title: string) => press(inRow(title, "Edit"));
export const save = (title: string) => press(inRow(title, "Save"));
export const cancel = (title: string) => press(inRow(title, "Cancel"));

export async function pressEscape(target: HTMLElement) {
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
  });
  await settle();
}
export async function type(target: HTMLInputElement, text: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setValue?.call(target, text);
    target.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}
export async function choose(target: HTMLSelectElement, value: string) {
  act(() => {
    target.value = value;
    target.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
}

/** The preview: the smallest box with its title and the example's total; null when not drawn. */
export function preview(): HTMLElement | null {
  let box: HTMLElement | null =
    [...document.querySelectorAll<HTMLElement>("body *")].find(
      (one) => one.children.length === 0 && words(one) === "How it looks to a customer",
    ) ?? null;
  while (box && !words(box).includes("$300")) box = box.parentElement;
  return box;
}
