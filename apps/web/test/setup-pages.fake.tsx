// The setup steps (B322) on the real router, gate, session and API client, over a fetch that acts like
// the API: it keeps businesses, job types and logos, refuses what the API refuses, and checks each
// answer against the contract. No network. Never shipped.
// Assumed markup:
// - a step's title is the <h1> in <main>; "Step 2 of 5" is text on the page
// - a trade is a role="radio" named by the trade; Continue, Back, Upload, Replace, Remove, Try again and
//   "+ Add your own" are buttons; Finish later is a button or a link
// - step 2's fields have the labels "Business name" and "Business phone"; the logo has one
//   <input type="file">, which may be hidden
// - a job type of step 3 is one <li> with a role="checkbox" named by it, and two price inputs named
//   "Drain cleaning, from" and "Drain cleaning, to"; an added row has a "Job type name" input first
// - a field's line is a role="alert" in its row, or the note its aria-describedby points to
// - step 4 (B472): the choices are role="radio" named "I have techs They get..." and "I work alone ..."; the
//   share is an input named "Tech share", by it "Lower share" and "Raise share", and "50%" is a button
// - Ready (B472): a row is a role="group" named by its title, with a link named "Edit Tech share"
// - the preview is one aria-hidden="true" box that is not on the page under 900 px
import {
  addJobType,
  archiveJobType,
  type BusinessActions,
  type BusinessDetails,
  type BusinessLogo,
  businessesFromToken,
  confirmGetStartedSetup,
  createBusiness,
  createInvite,
  DEFAULT_TECH_PERCENT,
  editJobType,
  finishBusinessLogo,
  getBoard,
  getBusinessDetails,
  getBusinessLogo,
  getBusinessSplit,
  getGetStarted,
  getMyLogin,
  getStartedStepKeys,
  type JobType,
  listInvites,
  listJobTypes,
  listMyBusinesses,
  MAX_JOB_TYPES,
  type PendingInvite,
  type PhoneE164,
  type RouteContract,
  setBusinessSplit,
  startBusinessLogo,
  type TradePackKey,
  tradePacks,
  updateBusinessDetails,
} from "@jovi/shared";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { expect, vi } from "vitest";
import {
  API_URL,
  CODE,
  CONFIGURED,
  loadPage,
  type memoryStorage,
  STAY_LOGGED_IN,
  stubBrowser,
  type WebSessionAnswers,
} from "./auth.fake";
import { board } from "./board.fake";
import { stubWindowWidth } from "./match-media.fake";

export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const B = "0193b6a0-7c00-7000-8000-00000000000b";
export const C = "0193b6a0-7c00-7000-8000-00000000000c";
export const OWNER: BusinessActions[string] = [
  "business.manage",
  "job.create",
  "job.view_all",
  "team.manage",
];
export const ZONE = "America/Chicago";
export const NAME = "Bright Home Services";
export const PHONE = "214-555-0142";
export const PHONE_E164 = "+12145550142";
/** Longest wait for a page: this machine may run other suites too. */
export const PAGE_MS = 5000;
const LOGIN_PHONE = "+15552140198" as PhoneE164;
const STORAGE = "https://abcdefgh.supabase.co/storage/v1/object";
const NOW = "2026-12-23T15:00:00.000Z";
const MAX_BUSINESSES = 5;

type Body = Record<string, unknown>;
type Tab = ReturnType<typeof memoryStorage>;
/** "network": the call never reached the API. "lost": the API did the work and the answer got lost. */
export type Failure = "network" | "lost" | { status: number; code: string };
export const BUSY: Failure = { status: 503, code: "database_busy" };

export interface Call {
  /** The contract's route id, "refresh" for a new token, or "PUT" for a file sent to Storage. */
  id: string;
  userId: string;
  params: Record<string, string>;
  query: Body;
  body: Body;
  key: string | null;
}

interface SavedType extends JobType {
  /** The pack it came from; null when the owner added it. */
  pack: string | null;
  archivedAt: string | null;
}
interface Business {
  ownerId: string;
  details: BusinessDetails;
  types: SavedType[];
  logo: BusinessLogo | null;
  /** The default tech share. */
  percent: number;
  invites: PendingInvite[];
}

let made = 0;
const newId = () => {
  made += 1;
  return `0193b6a0-7c00-7000-9000-${String(made).padStart(12, "0")}`;
};

/** A live job type. Prices in cents. */
export const jobType = (
  name: string,
  priceMinCents: number | null = null,
  priceMaxCents: number | null = null,
): SavedType => ({
  id: newId(),
  key: name.toLowerCase().replace(/\W+/g, "_"),
  name,
  icon: "wrench",
  durationMinutes: 60,
  priceMinCents,
  priceMaxCents,
  fields: [],
  pack: "plumbing",
  archivedAt: null,
});

/** Six plumbing types, three with a price, as the picture. */
export const pictureTypes = () => [
  jobType("Drain cleaning", 12_000, 25_000),
  jobType("Leak repair", 15_000, 40_000),
  jobType("Water heater", 90_000, 180_000),
  jobType("Toilet repair"),
  jobType("Faucet or sink"),
  jobType("Sewer line"),
];

const newWorld = () => ({
  userId: "user-1",
  /** Actions in the next token, by person. */
  members: {} as Record<string, Record<string, BusinessActions[string]>>,
  businesses: {} as Record<string, Business>,
  calls: [] as Call[],
  /** What the next calls of a route answer, one each. */
  failing: {} as Record<string, Failure[]>,
  holds: {} as Record<string, Promise<void>>,
  /** Adds the API kept, by Idempotency-Key. */
  added: new Map<string, { body: string; jobType: SavedType }>(),
  /** Job types that jobs use: an edit answers a new id. */
  inUse: new Set<string>(),
  logos: {} as Record<string, { businessId: string; body: Body; isSent: boolean }>,
  /** The person's own name; null: none saved. */
  name: "Marcus Reed" as string | null,
});
export let world = newWorld();

/** A business the person already has. */
export function hasBusiness(
  id: string,
  parts: Partial<BusinessDetails> = {},
  types: SavedType[] = pictureTypes(),
  actions: BusinessActions[string] = OWNER,
) {
  world.businesses[id] = {
    ownerId: world.userId,
    details: {
      id,
      name: NAME,
      phone: PHONE_E164,
      address: null,
      timeZone: ZONE,
      googlePlace: null,
      settleUp: { weekday: 5, nextOn: "2026-12-25" },
      ...parts,
    },
    types,
    logo: null,
    percent: DEFAULT_TECH_PERCENT,
    invites: [],
  };
  world.members[world.userId] = { ...world.members[world.userId], [id]: actions };
}

export const savedLogo = (id: string, body: Body): BusinessLogo => ({
  id,
  fileName: String(body.fileName),
  mimeType: body.mimeType as BusinessLogo["mimeType"],
  sizeBytes: Number(body.sizeBytes),
  addedAt: NOW,
  url: `${STORAGE}/sign/logos/${id}?token=read`,
  expiresAt: "2026-12-23T16:00:00.000Z",
});

export function businessOf(id: string): Business {
  const found = world.businesses[id];
  if (!found) throw new Error(`The API has no business ${id}`);
  return found;
}
const live = (id: string) => businessOf(id).types.filter((one) => one.archivedAt === null);
/** What New job offers: the live job types. */
export const offered = (id: string) => live(id).map((one) => one.name);
export function typeNamed(id: string, name: string): SavedType {
  const found = live(id).find((one) => one.name === name);
  if (!found) throw new Error(`No live job type ${name}`);
  return found;
}

/** Refused, as the API does. */
class Refused extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly path?: string,
  ) {
    super(code);
  }
}
const publicType = ({ pack: _pack, archivedAt: _archivedAt, ...rest }: SavedType): JobType => rest;

/** jobs.load_trade_pack: another pack's rows, live or archived, keep the first pack. */
function loadPack(business: Business, key: TradePackKey) {
  if (business.types.some((one) => one.pack !== null && one.pack !== key)) return;
  for (const template of tradePacks[key].jobTypes) {
    const isThere = business.types.some(
      (one) => one.key === template.key && one.archivedAt === null,
    );
    if (!isThere) business.types.push({ ...template, id: newId(), pack: key, archivedAt: null });
  }
}

function create(body: Body, userId: string) {
  const id = String(body.id);
  const before = world.businesses[id];
  if (before && before.ownerId !== userId) throw new Refused(409, "business_id_taken");
  const own = Object.values(world.businesses).filter((one) => one.ownerId === userId);
  if (!before && own.length >= MAX_BUSINESSES) throw new Refused(409, "business_limit_reached");
  const sent = body.tradePack as TradePackKey;
  if (!before) {
    hasBusiness(
      id,
      { name: String(body.name), phone: null, timeZone: String(body.timeZone), trade: sent },
      [],
      OWNER,
    );
  }
  const business = businessOf(id);
  // B537: the first trade stays, unless it was other; a business from before keeps none.
  if (business.details.trade === "other") business.details.trade = sent;
  loadPack(business, business.details.trade ?? sent);
  const { name, timeZone } = business.details;
  return {
    business: { id, name, timeZone, defaultTechPercent: Number(body.defaultTechPercent) },
    jobTypes: live(id).map(publicType),
  };
}

function nameIsTaken(businessId: string, name: unknown, self?: string) {
  const wanted = String(name).trim().toLowerCase();
  return live(businessId).some((one) => one.id !== self && one.name.toLowerCase() === wanted);
}

function add(body: Body, key: string | null) {
  if (!key) throw new Refused(400, "idempotency_key_missing");
  const { businessId, ...fields } = body;
  const id = String(businessId);
  const before = world.added.get(key);
  if (before) {
    if (before.body !== JSON.stringify(body)) throw new Refused(409, "idempotency_key_reused");
    return { jobType: publicType(before.jobType) };
  }
  if (nameIsTaken(id, body.name)) throw new Refused(409, "job_type_name_taken");
  if (live(id).length >= MAX_JOB_TYPES) throw new Refused(409, "job_types_full");
  const next = { ...jobType(String(body.name)), ...(fields as Partial<JobType>), pack: null };
  businessOf(id).types.push(next);
  world.added.set(key, { body: JSON.stringify(body), jobType: next });
  return { jobType: publicType(next) };
}

function edit(id: string, body: Body) {
  const { businessId, ...changes } = body;
  const business = businessOf(String(businessId));
  const saved = live(business.details.id).find((one) => one.id === id);
  if (!saved) throw new Refused(404, "not_found");
  if (changes.name !== undefined && nameIsTaken(business.details.id, changes.name, id)) {
    throw new Refused(409, "job_type_name_taken");
  }
  const next = { ...saved, ...(changes as Partial<JobType>) };
  if (next.priceMinCents !== null && next.priceMaxCents !== null) {
    if (next.priceMinCents > next.priceMaxCents) {
      throw new Refused(400, "validation_failed", "priceMinCents");
    }
  }
  if (world.inUse.has(id)) next.id = newId();
  business.types = business.types.map((one) => (one === saved ? next : one));
  return { jobType: publicType(next) };
}

function archive(id: string, body: Body) {
  const saved = businessOf(String(body.businessId)).types.find((one) => one.id === id);
  if (!saved) throw new Refused(404, "not_found");
  saved.archivedAt ??= NOW;
  return { archivedAt: saved.archivedAt };
}

function startLogo(businessId: string, body: Body) {
  const id = String(body.id);
  if (world.logos[id]) throw new Refused(409, "logo_id_taken");
  world.logos[id] = { businessId, body, isSent: false };
  return {
    logoId: id,
    upload: {
      url: `${STORAGE}/upload/sign/logos/${id}?token=t`,
      method: "PUT",
      expiresAt: "2026-12-23T17:00:00.000Z",
    },
  };
}

function finishLogo(businessId: string, id: string) {
  const started = world.logos[id];
  if (started?.businessId !== businessId) throw new Refused(404, "not_found");
  if (!started.isSent) throw new Refused(409, "file_missing");
  const logo = savedLogo(id, started.body);
  businessOf(businessId).logo = logo;
  return { logo };
}

/** A live invite, sent by email. */
export const invite = (name: string, parts: Partial<PendingInvite> = {}): PendingInvite => ({
  id: newId(),
  name,
  phone: null,
  email: "luis@example.com",
  channel: "email",
  techPercent: DEFAULT_TECH_PERCENT,
  sentAt: NOW,
  // A week from the real clock, which these pages read: a fixed day would end one day.
  expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  expired: false,
  ...parts,
});

/** The secret part of every invite link. */
export const LINK_TOKEN = "k7Qx9-setup-invite-token-k7Qx9-setup-invite-token";

function sendInvite(businessId: string, body: Body) {
  const business = businessOf(businessId);
  const made = invite(String(body.name), {
    phone: (body.phone as PhoneE164 | undefined) ?? null,
    email: (body.email as string | undefined) ?? null,
    channel: body.channel as PendingInvite["channel"],
    techPercent: Number(body.techPercent ?? business.percent),
  });
  business.invites = [made, ...business.invites];
  const { sentAt: _sentAt, expired: _expired, ...answered } = made;
  return {
    invite: { ...answered, businessId },
    token: LINK_TOKEN,
    link: `https://app.example.com/join#t=${LINK_TOKEN}`,
    ...(body.channel === "email" && { emailSent: true }),
  };
}

const splitOf = (businessId: string) => ({
  split: { businessId, defaultTechPercent: businessOf(businessId).percent },
});

const checklist = (isConfirmed: boolean) => ({
  steps: getStartedStepKeys.map((key) => ({
    key,
    done: isConfirmed && key === "job_types_and_split",
  })),
  doneCount: isConfirmed ? 1 : 0,
  allDone: false,
  hidden: false,
  show: true,
});

type Work = (call: Call, businessId: string) => unknown;
const WORK: [RouteContract, Work][] = [
  [createBusiness, ({ body, userId }) => create(body, userId)],
  [getBusinessDetails, (_, id) => ({ business: businessOf(id).details })],
  [
    updateBusinessDetails,
    ({ body }, id) => {
      const business = businessOf(id);
      business.details = { ...business.details, ...(body as Partial<BusinessDetails>) };
      return { business: business.details };
    },
  ],
  [getBusinessLogo, (_, id) => ({ logo: businessOf(id).logo })],
  [startBusinessLogo, ({ body }, id) => startLogo(id, body)],
  [finishBusinessLogo, ({ params }, id) => finishLogo(id, params.logoId ?? "")],
  [listJobTypes, (_, id) => ({ jobTypes: live(id).map(publicType) })],
  [addJobType, ({ body, key }) => add(body, key)],
  [editJobType, ({ params, body }) => edit(params.jobTypeId ?? "", body)],
  [archiveJobType, ({ params, body }) => archive(params.jobTypeId ?? "", body)],
  [confirmGetStartedSetup, () => checklist(true)],
  [getBusinessSplit, (_, id) => splitOf(id)],
  [
    setBusinessSplit,
    ({ body }, id) => {
      businessOf(id).percent = Number(body.defaultTechPercent);
      return splitOf(id);
    },
  ],
  [createInvite, ({ body }, id) => sendInvite(id, body)],
  [listInvites, (_, id) => ({ invites: businessOf(id).invites })],
  // What Today and the sidebar ask.
  [getMyLogin, () => ({ email: "marcus@example.com", username: null, name: world.name })],
  [getBoard, () => board()],
  [getGetStarted, () => checklist(false)],
  [
    listMyBusinesses,
    ({ userId }) => ({
      businesses: Object.values(world.businesses)
        .filter((one) => one.ownerId === userId)
        .map(({ details }) => ({ id: details.id, name: details.name, owner: true, features: [] })),
    }),
  ],
];

/** The routes the setup steps may use. */
const SETUP_ROUTES = new Set(
  WORK.map(([route]) => route)
    .filter(
      (route) =>
        ![getBoard, getGetStarted, getMyLogin, listMyBusinesses].some((one) => one.id === route.id),
    )
    .map((route) => route.id),
);
const WRITES = /^(create|update|start|finish|add|edit|archive|confirm|set|remove|PUT)/;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const refusedAnswer = (status: number, code: string, path?: string) =>
  json(status, {
    error: { code, message: code, ...(path ? { details: [{ path, message: code }] } : {}) },
  });

/** The params of `path` when it is the route's, else null. */
function paramsOf(route: RouteContract, method: string, path: string) {
  if (route.method.toUpperCase() !== method) return null;
  const names = [...route.path.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? "");
  const found = path.match(new RegExp(`^${route.path.replace(/\{\w+\}/g, "([^/]+)")}$`));
  return found ? Object.fromEntries(names.map((name, at) => [name, found[at + 1] ?? ""])) : null;
}

interface Asked {
  method: string;
  url: URL;
  init: RequestInit | undefined;
}
const readToken = (init: RequestInit | undefined) =>
  new Headers(init?.headers).get("authorization")?.slice("Bearer ".length) ?? "";
const personOf = (token: string) =>
  (
    JSON.parse(atob((token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/"))) as {
      sub: string;
    }
  ).sub;

/** The route's own refusals before its work: a wrong body, or an action the token does not hold. */
function checkCall(route: RouteContract, call: Call, token: string): string {
  const parsed = route.body?.safeParse(call.body);
  if (parsed && !parsed.success) {
    throw new Refused(400, "validation_failed", String(parsed.error.issues[0]?.path[0] ?? ""));
  }
  if (parsed) call.body = parsed.data as Body;
  const id = String(call.params.businessId ?? call.query.businessId ?? call.body.businessId ?? "");
  const { access } = route;
  if (access !== "business.manage" && access !== "team.manage") return id;
  if (!businessesFromToken(token)[id]?.includes(access)) {
    throw new Refused(403, "permission_denied");
  }
  return id;
}

function doWork(route: RouteContract, work: Work, call: Call, token: string): Response {
  try {
    const value = work(call, checkCall(route, call, token));
    const { status, schema } = route.response;
    schema?.parse(value);
    return json(status, value);
  } catch (error) {
    if (error instanceof Refused) return refusedAnswer(error.status, error.code, error.path);
    throw error;
  }
}

/** Notes the call, waits for its hold and gives its listed failure. */
async function arrive(call: Call): Promise<Failure | undefined> {
  world.calls.push(call);
  const failure = world.failing[call.id]?.shift();
  await world.holds[call.id];
  return failure;
}
const networkDown = (): never => {
  throw new TypeError("fetch failed");
};

async function apiAnswer({ method, url, init }: Asked): Promise<Response> {
  const token = readToken(init);
  for (const [route, work] of WORK) {
    const params = paramsOf(route, method, url.pathname);
    if (!params) continue;
    const call: Call = {
      id: route.id,
      userId: personOf(token),
      params,
      query: Object.fromEntries(url.searchParams),
      body: JSON.parse(String(init?.body ?? "{}")) as Body,
      key: new Headers(init?.headers).get("idempotency-key"),
    };
    const failure = await arrive(call);
    if (failure === "network") return networkDown();
    if (failure && failure !== "lost") return refusedAnswer(failure.status, failure.code);
    const answer = doWork(route, work, call, token);
    return failure === "lost" ? networkDown() : answer;
  }
  return refusedAnswer(404, "not_found");
}

const plainCall = (id: string): Call => ({
  id,
  userId: world.userId,
  params: {},
  query: {},
  body: {},
  key: null,
});

async function storageAnswer(url: URL, init: RequestInit | undefined): Promise<Response> {
  const id = url.pathname.split("/").at(-1) ?? "";
  const failure = await arrive({ ...plainCall("PUT"), body: { id, file: init?.body } });
  if (failure === "network") return networkDown();
  if (failure && failure !== "lost") return refusedAnswer(failure.status, failure.code);
  const started = world.logos[id];
  if (!started) return refusedAnswer(404, "not_found");
  started.isSent = true;
  return json(200, { Key: id });
}

const isRefresh = (url: URL) =>
  url.searchParams.get("grant_type") === "refresh_token" ||
  url.pathname === "/auth/web-session/refresh";

/** The next calls of a route answer this, one each. */
export function fail(id: string, ...answers: Failure[]) {
  world.failing[id] = [...(world.failing[id] ?? []), ...answers];
}
/** The route's calls wait until the returned function runs. */
export function hold(id: string) {
  let release: () => void = () => undefined;
  world.holds[id] = new Promise<void>((resolve) => {
    release = resolve;
  });
  return () => {
    delete world.holds[id];
    release();
  };
}

export const callsOf = (id: string) => world.calls.filter((one) => one.id === id);
/** Every call the setup steps made, in order. */
export const setupCalls = () => world.calls.filter((one) => SETUP_ROUTES.has(one.id));
/** Every write and new token, in order. */
export const writes = () =>
  world.calls.map((one) => one.id).filter((id) => WRITES.test(id) || id === "refresh");

let host: HTMLElement;
let root: Root;
const realZone = Intl.DateTimeFormat.prototype.resolvedOptions;
export let screenWidth: ReturnType<typeof stubWindowWidth>;

/** Call in `beforeEach`: a new owner with no business, in Chicago, on a wide window. */
export function setUp() {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  world = newWorld();
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (
    this: Intl.DateTimeFormat,
  ) {
    return { ...realZone.call(this), timeZone: ZONE };
  });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
}

/** Call in `afterEach`. */
export function tearDown() {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
}

interface OpenOptions {
  width?: number;
  /** The same tab again, still signed in: a reload. */
  tab?: Tab;
  signedOut?: boolean;
  /** Signed in with "Stay logged in": the API's cookie owns the refresh (B277). */
  webSession?: WebSessionAnswers;
}

/** Opens the app at an address, signed in as `world.userId`. */
export async function open(
  at: string,
  { width = 1440, tab, signedOut, webSession }: OpenOptions = {},
) {
  const remember = webSession !== undefined;
  const browser = stubBrowser({
    person: () => ({ userId: world.userId, businesses: world.members[world.userId] ?? {} }),
    ...(tab ? { tab } : {}),
    ...(webSession ? { webSession } : {}),
  });
  screenWidth = stubWindowWidth(width);
  const other = browser.fetch.getMockImplementation();
  browser.fetch.mockImplementation(async (input, init) => {
    const url = new URL(String(input instanceof Request ? input.url : input), "http://x");
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.href.startsWith(API_URL)) return apiAnswer({ method, url, init });
    if (url.href.startsWith(STORAGE)) return storageAnswer(url, init);
    // A new token: noted, so a test sees it between the writes.
    if (isRefresh(url)) await arrive(plainCall("refresh"));
    if (!other) throw new Error("No fetch to fall back to");
    return other(input, init);
  });
  const { auth } = await loadPage(remember ? STAY_LOGGED_IN : CONFIGURED);
  const { authClient, sessionStore } = auth.getWebAuth();
  const logIn = () =>
    act(async () => void (await authClient.verifyCode(LOGIN_PHONE, CODE, { remember })));
  await act(async () => sessionStore.start());
  if (!tab && !signedOut) await logIn();
  // Variable paths, imported after loadPage: they share its auth module.
  const [routerPath, sessionPath] = ["../src/router", "../src/session-end"];
  const { router } = (await import(
    /* @vite-ignore */ routerPath
  )) as typeof import("../src/router");
  const { followSessionRun, SessionPage } = (await import(
    /* @vite-ignore */ sessionPath
  )) as typeof import("../src/session-end");
  router.update({ history: createMemoryHistory({ initialEntries: [at] }) });
  const session = followSessionRun();
  // SessionPage makes a new client for each person; no retries on the first, so a test needn't wait.
  session.client().setDefaultOptions({ queries: { retry: false } });
  await act(async () =>
    root.render(
      <SessionPage page={session}>
        <RouterProvider router={router} />
      </SessionPage>,
    ),
  );
  return {
    tab: browser.tab,
    router,
    logIn,
    logOut: () => act(async () => auth.logOut()),
    path: () => router.state.location.pathname,
    search: () => router.state.location.search as Record<string, unknown>,
    href: () => router.state.location.href,
    browserBack: async () => {
      await act(async () => router.history.back());
      await settle();
    },
  };
}
export type Page = Awaited<ReturnType<typeof open>>;

/** The same tab loads the same address again. */
export async function reload(page: Page) {
  const at = page.href();
  act(() => root.unmount());
  root = createRoot(host);
  return open(at, { tab: page.tab });
}

/** 50 ms: a Base UI panel leaves the page two frames after it closes. */
export async function settle() {
  await act(async () => {
    if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(50);
    else await new Promise((done) => setTimeout(done, 50));
  });
}
export const until = (check: () => void) => vi.waitFor(check, PAGE_MS);
export const atPath = (page: Page, path: string) => until(() => expect(page.path()).toBe(path));

export const words = (one: Element | null | undefined) =>
  one?.textContent?.replace(/\s+/g, " ").trim() ?? "";
export const shown = () => words(host);
export const main = () => host.querySelector("main");
export const shows = (part: string) => until(() => expect(shown()).toContain(part));
/** Every line the page says is wrong. */
export const lines = () => [...host.querySelectorAll('[role="alert"]')].map(words).join(" ");

/** Its words without what a screen reader skips (the % of the share). */
function named(node: Element): string {
  const copy = node.cloneNode(true) as Element;
  for (const one of copy.querySelectorAll('[aria-hidden="true"]')) one.remove();
  return words(copy);
}
/** The name a screen reader says. */
export function nameOf(one: Element): string {
  const by = one.getAttribute("aria-labelledby");
  if (by)
    return by
      .split(/\s+/)
      .map((id) => words(document.getElementById(id)))
      .join(" ");
  const label = one.id ? document.querySelector(`label[for="${CSS.escape(one.id)}"]`) : null;
  return one.getAttribute("aria-label") ?? named(label ?? one.closest("label") ?? one);
}
const pressable = () => [...host.querySelectorAll<HTMLElement>("button, a")];
export const button = (name: string) => pressable().find((one) => nameOf(one) === name);
export const isOff = (one: HTMLElement | undefined) =>
  one?.hasAttribute("disabled") === true || one?.getAttribute("aria-disabled") === "true";
export async function press(name: string) {
  const target = button(name);
  if (!target) throw new Error(`No "${name}" button on the page`);
  await act(async () => target.click());
}
export const pressContinue = () => press("Continue");

export const trades = () => [...host.querySelectorAll<HTMLElement>('[role="radio"]')];
export const pickedTrade = () =>
  trades()
    .filter((one) => one.getAttribute("aria-checked") === "true")
    .map(nameOf);
export async function pickTrade(name: string) {
  await until(() => expect(trades().map(nameOf), "the trade tiles").toContain(name));
  await act(async () =>
    trades()
      .find((one) => nameOf(one) === name)
      ?.click(),
  );
}

export async function typeIn(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const inputs = () => [...host.querySelectorAll<HTMLInputElement>("input")];
export const findField = (name: string) => inputs().find((one) => nameOf(one) === name);
export function field(name: string): HTMLInputElement {
  const found = findField(name);
  if (!found) throw new Error(`No "${name}" field on the page`);
  return found;
}
const NOTE = "aria-describedby";
/** The line or hint under a field. */
export const noteOf = (one: Element) =>
  (one.getAttribute(NOTE) ?? "")
    .split(/\s+/)
    .map((id) => words(document.getElementById(id)))
    .join(" ");
export async function fillBusiness(name = NAME, phone = PHONE) {
  await typeIn(field("Business name"), name);
  await typeIn(field("Business phone"), phone);
}

export const png = (name = "logo.png", bytes = 1000, type = "image/png") =>
  new File([new Uint8Array(bytes)], name, { type });
export async function pickLogo(file: File) {
  const input = host.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("No logo file input on the page");
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await act(async () => void input.dispatchEvent(new Event("change", { bubbles: true })));
}
/** The logo pictures on the form and in the preview, by their address. */
export const logoPictures = (within: Element | null) =>
  [...(within?.querySelectorAll("img") ?? [])]
    .map((one) => one.getAttribute("src") ?? "")
    .filter((src) => /^(blob|data):/.test(src) || src.includes("/logos/"));

/** The preview: the hidden box with the most words (icons are hidden too). */
export const preview = () =>
  [...host.querySelectorAll('[aria-hidden="true"]')]
    .filter((one) => words(one).length > 20)
    .sort((one, two) => words(two).length - words(one).length)[0] ?? null;

/** Step 1 to step 2 as a new owner. */
export async function openStep2(trade = "Plumbing") {
  const page = await open("/");
  await pickTrade(trade);
  await pressContinue();
  await atStep2(page);
  return page;
}
export async function atStep2(page: Page) {
  await atPath(page, "/setup/business");
  await until(() => expect(findField("Business name"), "step 2's fields").toBeDefined());
}

export const rows = () =>
  [...host.querySelectorAll<HTMLElement>("main li")].filter((one) =>
    one.querySelector('[role="checkbox"]'),
  );
const boxOf = (one: Element) => one.querySelector<HTMLElement>('[role="checkbox"]');
const nameInput = (one: Element) =>
  [...one.querySelectorAll<HTMLInputElement>("input")].find(
    (each) => nameOf(each) === "Job type name",
  );
/** A row's job type: the typed name of an added row, else its tick's name. */
export const rowName = (one: HTMLElement) => {
  const box = boxOf(one);
  return nameInput(one)?.value ?? (box ? nameOf(box) : "");
};
export const rowNames = () => rows().map(rowName);
export const isTicked = (one: Element) => boxOf(one)?.getAttribute("aria-checked") === "true";
export function row(name: string): HTMLElement {
  const found = rows().find((one) => rowName(one) === name);
  if (!found) throw new Error(`No job type row "${name}"`);
  return found;
}
export async function tick(name: string) {
  const box = boxOf(row(name));
  await act(async () => box?.click());
}
export const newNameField = () => {
  const found = rows().map(nameInput).filter(Boolean).at(-1);
  if (!found) throw new Error("No added row with a name field");
  return found;
};
const priceField = (name: string, side: "from" | "to") => findField(`${name}, ${side}`);
export const prices = (name: string) =>
  (["from", "to"] as const).map((side) =>
    priceField(name, side)
      ?.value.replace(/[$,\s]/g, "")
      .replace(/\.00$/, ""),
  );
export async function typePrice(name: string, side: "from" | "to", value: string) {
  await typeIn(field(`${name}, ${side}`), value);
}
/** The lines of one row. */
export const rowLines = (name: string) => {
  const one = row(name);
  const alerts = [...one.querySelectorAll('[role="alert"]')].map(words);
  return [...alerts, ...[...one.querySelectorAll(`[${NOTE}]`)].map(noteOf)].join(" ").trim();
};

export const step3 = (id: string) => `/setup/job-types?businessId=${id}`;
export async function atStep3(page: Page, count?: number) {
  await atPath(page, "/setup/job-types");
  await until(() =>
    count === undefined
      ? expect(rows().length, "job type rows").toBeGreaterThan(0)
      : expect(rows(), "job type rows").toHaveLength(count),
  );
}
/** Opens step 3 of a business with the picture's job types. */
export async function openStep3(types = pictureTypes()) {
  hasBusiness(A, {}, types);
  const page = await open(step3(A));
  await atStep3(page);
  return page;
}

/** A step 4 choice by the start of its words. */
export function choice(name: string): HTMLElement {
  const found = trades().find((one) => nameOf(one).startsWith(name));
  if (!found) throw new Error(`No choice "${name}" on the page`);
  return found;
}
export const isPicked = (name: string) => choice(name).getAttribute("aria-checked") === "true";
export const pickChoice = (name: string) => act(async () => choice(name).click());
/** The typed share, without its %. */
export const share = () => findField("Tech share")?.value.replace("%", "").trim();
export const typeShare = (text: string) => typeIn(field("Tech share"), text);

export const step4 = (id: string) => `/setup/techs?businessId=${id}`;
export async function atStep4(page: Page) {
  await atPath(page, "/setup/techs");
  await until(() => expect(trades(), "step 4's choices").toHaveLength(2));
}
/** Opens step 4 of a business with this default share. */
export async function openStep4(
  percent = DEFAULT_TECH_PERCENT,
  parts: Partial<BusinessDetails> = {},
) {
  hasBusiness(A, parts);
  businessOf(A).percent = percent;
  const page = await open(step4(A));
  await atStep4(page);
  return page;
}

export const ready = (id: string) => `/setup/ready?businessId=${id}`;
/** Ready's rows as [title, what it says without Edit]. */
export const readyRows = () =>
  [...host.querySelectorAll<HTMLElement>('main [role="group"]')].map((one) => {
    const title = nameOf(one);
    return [title, words(one).slice(title.length).replace(/Edit$/, "").trim()];
  });
export async function atReady(page: Page) {
  await atPath(page, "/setup/ready");
  await until(() => expect(readyRows().length, "Ready's rows").toBeGreaterThan(0));
}
