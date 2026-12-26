// The estimate page (B334) in happy-dom: a fake API that keeps estimates the way the real one
// answers (contract/estimates.ts and the API's estimate routes), a signed in person, a small router
// with the real AuthGate, and ways to find, type and press. Never shipped.
// A test file mocks "../../api" with `fakeApi` and "../auth/hooks/use-session" with `fakeSession`
// from estimate-session.fake.ts.
// Assumed markup:
// - fields: `input[name="text"|"quantity"|"price"]`, one of each per item; `input[name="taxPercent"]`,
//   `input[name="validDays"]`, `textarea[name="note"]`; each in a <label> or with aria-label
// - a field's problem is the text that its `aria-describedby` points to
// - buttons by their words; a remove button's name holds "Remove" and the item's text
// - a check is `role="alertdialog"` with "Confirm" (and for a decision "By phone", "In person",
//   "By message"); the leave check has "Leave without saving" and "Keep editing"
// - the card is a `<section>` headed "Estimate"
// - a banner is a live region (`role="status"` or `"alert"`) with its action's button in it
import type { Estimate, JobDetail } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { vi } from "vitest";
import type { LinkComponent } from "../src/features/ui";
import { A, resetSession } from "./estimate-session.fake";
import { CHICAGO, tablePage } from "./jobs-table.fake";

export { A, B, OWNER, signedIn } from "./estimate-session.fake";
export const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
export const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000d1";
export const EMAIL = "sarah.miller@example.com";
/** 2:10 PM on 2026-12-22 in Chicago. */
export const NOW = "2026-12-22T20:10:00.000Z";
/** Dec 22 in Chicago, already Dec 23 in UTC. */
export const SENT_AT = "2026-12-23T03:00:00.000Z";
/** Jan 21 in Chicago, already Jan 22 in UTC. */
export const VALID_UNTIL = "2027-01-22T03:00:00.000Z";
/** When its email failed for good (B532). */
export const FAILED_AT = "2026-12-22T19:30:00.000Z";

type Body = Record<string, unknown>;
type PageComponent = () => ReactNode;
export type Input = {
  params?: Body;
  query?: Body;
  body?: Body;
  idempotencyKey?: string;
};
type Line = { text: string; quantity: number; unitCents: number };

export const ok = (value: unknown) => ({ ok: true, value });
export const failed = (status: number, code: string) => ({
  ok: false,
  status,
  error: { code, message: "Refused" },
});
/** What the client answers when the API can't be reached: no status. */
export const offlineFailure = () => ({
  ok: false,
  error: { code: "service_unavailable", message: "Can't reach the API" },
});
/** An answer a test lets go later. */
export function held() {
  let release: (value: unknown) => void = () => undefined;
  const answer = new Promise((resolve) => {
    release = resolve;
  });
  return { answer: () => answer, release: (value: unknown) => release(value) };
}

const priced = (lines: Line[], taxBasisPoints: number) => {
  const rows = lines.map((l) => ({ ...l, totalCents: l.quantity * l.unitCents }));
  const subtotalCents = rows.reduce((sum, l) => sum + l.totalCents, 0);
  const taxCents = Math.round((subtotalCents * taxBasisPoints) / 10_000);
  return {
    lines: rows,
    subtotalCents,
    taxBasisPoints,
    taxCents,
    totalCents: subtotalCents + taxCents,
  };
};

export const DESIGN_LINES: Line[] = [
  { text: "Rekey cylinder", quantity: 2, unitCents: 4500 },
  { text: "Smart lock (Schlage Encode)", quantity: 1, unitCents: 24_900 },
  { text: "Install labor", quantity: 1, unitCents: 9500 },
];

let made = 500;
/** The design's estimate E-1007: a draft with total $469.81. */
export function estimate(
  parts: Partial<Omit<Estimate, "lines">> & { lines?: Line[] } = {},
): Estimate {
  made += 1;
  const { lines = DESIGN_LINES, taxBasisPoints = 825, ...rest } = parts;
  const sent = rest.status && rest.status !== "draft";
  return {
    id: `0193b6a0-7c00-7000-8000-${String(made).padStart(12, "0")}`,
    businessId: A,
    jobId: JOB,
    number: 1007,
    version: 1,
    previousVersionId: null,
    status: "draft",
    validDays: 30,
    note: "Old locks taken away.",
    createdAt: "2026-12-22T18:00:00.000Z",
    updatedAt: "2026-12-22T18:00:00.000Z",
    sentAt: sent ? SENT_AT : null,
    validUntil: sent ? VALID_UNTIL : null,
    emailFailedAt: null,
    emailWaitsUntil: null,
    emailChanged: false,
    decidedAt: null,
    decidedHow: null,
    decidedBy: null,
    ...priced(lines, taxBasisPoints),
    ...rest,
  };
}

export const server = {
  /** Versions of the job's estimate, oldest first. */
  estimates: [] as Estimate[],
  jobStatus: "accepted" as JobDetail["status"],
  quotedPriceCents: 13_000 as number | null,
  jobTaxBasisPoints: null as number | null,
  email: EMAIL as string | null,
  /** Every call, in order. */
  sent: [] as { id: string; input: Input }[],
  /** A test's own answer for a route id, instead of the server's. */
  answers: {} as Record<string, (input: Input) => unknown>,
};
/** Reads of the job's estimate, by either route. */
export const reads = () => sentTo("getJobEstimate").length + sentTo("getEstimate").length;
export const newest = () => server.estimates.at(-1) as Estimate;
export const sentTo = (id: string) =>
  server.sent.filter((one) => one.id === id).map((o) => o.input);
export const writes = () =>
  server.sent.filter((one) => /^(create|edit|send|resend|revise|decide)Estimate/.test(one.id));

let ticks = 0;
const tick = () => {
  ticks += 1;
  return new Date(Date.parse("2026-12-22T19:00:00.000Z") + ticks * 1000).toISOString();
};
const put = (next: Estimate) => {
  const at = server.estimates.findIndex((one) => one.id === next.id);
  if (at < 0) server.estimates.push(next);
  else server.estimates[at] = next;
  return ok({ estimate: next });
};
const changed = (from: Estimate, body: Body): Estimate => ({
  ...from,
  ...priced(
    (body.lines as Line[] | undefined) ?? from.lines,
    (body.taxBasisPoints as number | undefined) ?? from.taxBasisPoints,
  ),
  validDays: (body.validDays as number | undefined) ?? from.validDays,
  note: body.note === undefined ? from.note : (body.note as string) || null,
  updatedAt: tick(),
});

/** Another person saves the draft: new lines and a new `updatedAt`. */
export const savedByAnother = (
  lines: Line[] = [{ text: "Their line", quantity: 1, unitCents: 1100 }],
) => put(changed(newest(), { lines }));

const jobClosed = () => server.jobStatus === "done" || server.jobStatus === "canceled";
const byId = (input: Input) => server.estimates.find((e) => e.id === input.params?.estimateId);
/** The call holds an `updatedAt`, and the estimate was saved since. */
const isOld = (found: Estimate, { body }: Input) =>
  body?.updatedAt !== undefined && body.updatedAt !== found.updatedAt;

const routes: Record<string, (input: Input) => unknown> = {
  getCalendar: (input) =>
    ok({ timeZone: CHICAGO, from: input.query?.from, days: 1, techs: [], jobs: [] }),
  getJobDetail: (input) => ok({ job: jobDetail(input.params?.jobId as string) }),
  getCustomer: () =>
    ok({
      customer: {
        id: CUSTOMER,
        businessId: A,
        phone: "+13125550142",
        name: "Sarah Miller",
        pastJobCount: 0,
        lastAddress: "12 Oak St",
        email: server.email,
        spentCents: 0,
        lastJob: null,
        createdAt: "2026-12-01T15:00:00.000Z",
      },
    }),
  searchJobsTable: () =>
    ok(
      tablePage([
        {
          id: JOB,
          businessId: A,
          number: 1042,
          status: server.jobStatus,
          urgent: false,
          jobType: { name: "Smart lock install", icon: "lock" },
          customerId: CUSTOMER,
          customerName: "Sarah Miller",
          address: "12 Oak St",
          techId: null,
          techName: null,
          start: "2026-12-22T23:15:00.000Z",
          closedAt: null,
          amountCents: null,
          paymentMethod: null,
          unpaidInvoice: null,
          quotedPriceCents: server.quotedPriceCents,
        },
      ]),
    ),
  getJobEstimate: () =>
    server.estimates.length ? ok({ estimate: newest() }) : failed(404, "not_found"),
  getEstimate: (input) => {
    const found = byId(input);
    return found ? ok({ estimate: found }) : failed(404, "not_found");
  },
  createEstimate: (input) => {
    if (jobClosed()) return failed(409, "job_closed");
    if (server.estimates.length) return failed(409, "estimate_exists");
    const empty = estimate({ lines: [], taxBasisPoints: 0, note: null });
    return put(changed(empty, input.body ?? {}));
  },
  editEstimate: (input) => {
    const found = byId(input);
    if (!found) return failed(404, "not_found");
    if (jobClosed()) return failed(409, "job_closed");
    if (found.status !== "draft") return failed(409, "estimate_frozen");
    if (isOld(found, input)) return failed(409, "estimate_changed");
    return put(changed(found, input.body ?? {}));
  },
  sendEstimate: (input) => {
    const found = byId(input);
    if (!found) return failed(404, "not_found");
    if (jobClosed()) return failed(409, "job_closed");
    if (found.status !== "draft") return failed(409, "estimate_frozen");
    if (found.lines.length === 0) return failed(422, "no_lines");
    if (isOld(found, input)) return failed(409, "estimate_changed");
    if (!server.email) return failed(422, "no_customer_email");
    return put({
      ...found,
      status: "sent",
      sentAt: SENT_AT,
      validUntil: VALID_UNTIL,
      updatedAt: tick(),
    });
  },
  // B532: `updatedAt` stays, as the API keeps it.
  resendEstimate: (input) => {
    const found = byId(input);
    if (!found) return failed(404, "not_found");
    if (jobClosed()) return failed(409, "job_closed");
    if (found.status === "draft") return failed(409, "estimate_draft");
    if (found.status === "replaced") return failed(409, "estimate_replaced");
    if (found.status === "expired") return failed(409, "estimate_expired");
    if (found.status !== "sent") return failed(409, "already_decided");
    if (!server.email) return failed(422, "no_customer_email");
    return put({ ...found, emailFailedAt: null, emailChanged: false });
  },
  reviseEstimate: (input) => {
    const found = byId(input);
    if (!found) return failed(404, "not_found");
    if (jobClosed()) return failed(409, "job_closed");
    if (found.status === "draft") return failed(409, "estimate_draft");
    if (found.status === "approved") return failed(409, "estimate_approved");
    if (found.id !== newest().id) return failed(409, "not_newest");
    return put(
      estimate({
        lines: found.lines,
        taxBasisPoints: found.taxBasisPoints,
        note: found.note,
        version: found.version + 1,
        previousVersionId: found.id,
        updatedAt: tick(),
      }),
    );
  },
  decideEstimateByHand: (input) => {
    const found = byId(input);
    if (!found) return failed(404, "not_found");
    if (jobClosed()) return failed(409, "job_closed");
    if (found.status === "approved") return failed(409, "already_decided");
    if (found.status === "replaced") return failed(409, "estimate_replaced");
    if (found.totalCents !== input.body?.totalCents) return failed(409, "total_changed");
    if (isOld(found, input)) return failed(409, "estimate_changed");
    const decision = input.body?.decision as "approved" | "declined";
    if (decision === "approved") server.quotedPriceCents = found.totalCents;
    return put({
      ...found,
      status: decision,
      decidedAt: SENT_AT,
      decidedHow: input.body?.how as Estimate["decidedHow"],
      updatedAt: tick(),
    });
  },
};

function jobDetail(id: string): JobDetail {
  return {
    id,
    number: 1042,
    businessId: A,
    status: server.jobStatus,
    urgent: false,
    scheduledAt: "2026-12-22T23:15:00.000Z",
    createdAt: "2026-12-22T14:00:00.000Z",
    leadSource: null,
    jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
    durationMinutes: 60,
    jobType: {
      name: "Smart lock install",
      icon: "lock",
      priceMinCents: null,
      priceMaxCents: null,
      durationMinutes: 60,
    },
    techId: null,
    techName: null,
    quotedPriceCents: server.quotedPriceCents,
    taxBasisPoints: server.jobTaxBasisPoints,
    jobPercent: null,
    customer: {
      id: CUSTOMER,
      name: "Sarah Miller",
      phone: "+13125550142",
      address: "12 Oak St",
      notes: null,
    },
    timeline: [],
    openOffers: [],
    declinedTechIds: [],
    customFieldList: [],
    givenBack: null,
  };
}

export const fakeApi = {
  getApi: () => ({
    call: async (route: { id: string }, input: Input) => {
      server.sent.push({ id: route.id, input: structuredClone(input) });
      const answer = server.answers[route.id] ?? routes[route.id];
      return answer ? structuredClone(await answer(input)) : failed(404, "not_found");
    },
  }),
};
/** The real answer of a route, for a test that wraps it. */
export const real = (id: string, input: Input) => routes[id]?.(input);
/** More routes for a page of its own (the invoice page, B336). */
export const addRoutes = (more: typeof routes) => Object.assign(routes, more);

export let host: HTMLElement;
let root: Root;
export let client: QueryClient;
let router: { history: { push: (to: string) => void; back: () => void }; state: unknown };
let online = true;

export function setUp() {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  server.estimates = [];
  server.jobStatus = "accepted";
  server.jobTaxBasisPoints = null;
  server.quotedPriceCents = 13_000;
  server.email = EMAIL;
  server.sent = [];
  server.answers = {};
  resetSession();
  online = true;
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
}

export function tearDown() {
  act(() => root.unmount());
  host.remove();
  if (!online) goOnline();
  vi.useRealTimers();
}

export async function wait(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
export async function settle() {
  for (let i = 0; i < 8; i += 1) await wait(5);
}

export function goOffline() {
  online = false;
  act(() => {
    window.dispatchEvent(new Event("offline"));
  });
}
export function goOnline() {
  online = true;
  act(() => {
    window.dispatchEvent(new Event("online"));
  });
}

/**
 * Memory history that asks the page before going back, as the browser's does on `popstate`: the
 * router's own memory history asks only for push and replace.
 */
function browserLikeHistory(entries: string[]) {
  const history = createMemoryHistory({ initialEntries: entries });
  type Blocker = Parameters<typeof history.block>[0];
  const blockers = new Set<Blocker>();
  const { block, back } = history;
  history.block = (blocker) => {
    blockers.add(blocker);
    const unblock = block(blocker);
    return () => {
      blockers.delete(blocker);
      unblock();
    };
  };
  const mayGoBack = async () => {
    const currentLocation = history.location;
    const nextLocation = { ...currentLocation, href: "/", pathname: "/" };
    for (const { blockerFn } of blockers) {
      if (await blockerFn({ currentLocation, nextLocation, action: "BACK" })) return false;
    }
    return true;
  };
  // Never waited for, as in a browser: the answer comes from the check on the page.
  history.back = (options) => {
    void mayGoBack().then((may) => {
      if (may) back(options);
    });
  };
  return history;
}

const RouterLink: LinkComponent = ({ href, ...rest }) => <Link to={href} {...rest} />;

export const estimateUrl = (jobId = JOB) => `/jobs/${jobId}/estimate`;

/** Opens `url` with nothing held; the estimate and invoice routes show `page`, /jobs shows `jobs`. */
export async function open(page: PageComponent, url = estimateUrl(), jobs?: PageComponent) {
  act(() => root.unmount());
  root = createRoot(host);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // Loaded here: a static import of the app would run the mocks while this file still loads.
  const { AuthGate } = await import("../src/features/auth");
  const { LinkProvider } = await import("../src/features/ui");
  const top = createRootRoute({
    component: () => (
      <LinkProvider value={RouterLink}>
        <AuthGate setUp={null}>
          <Outlet />
        </AuthGate>
      </LinkProvider>
    ),
  });
  const at = (path: string, component: PageComponent) =>
    createRoute({ getParentRoute: () => top, path, component });
  const made = createRouter({
    routeTree: top.addChildren([
      at("/jobs/$jobId/estimate", page),
      at("/jobs/$jobId/invoice", page),
      at("/jobs", jobs ?? (() => <p>The jobs list</p>)),
      at("/log-in", () => <p>Log in page</p>),
      at("/", () => <p>Home page</p>),
    ]),
    history: browserLikeHistory(["/", url]),
  });
  router = made as unknown as typeof router;
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={made as never} />
      </QueryClientProvider>,
    );
  });
  await settle();
}

export const path = () => (router.state as { location: { pathname: string } }).location.pathname;
/** The whole address, with search and hash. */
export const address = () => (router.state as { location: { href: string } }).location.href;
export async function go(to: string) {
  await act(async () => router.history.push(to));
  await settle();
}
export async function goBack() {
  await act(async () => router.history.back());
  await settle();
}
/** The estimate and the job are read again in the background. */
export async function readAgain() {
  await act(async () => {
    await client.invalidateQueries({ queryKey: ["jobs"] });
  });
  await settle();
}

export const words = (one: Element | null | undefined) =>
  one?.textContent?.replace(/\s+/g, " ").trim() ?? "";
export const shown = () => words(document.body);

export const named = (scope: ParentNode, name: string) =>
  [...scope.querySelectorAll<HTMLButtonElement>("button")].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
export const button = (name: string) => named(document, name);
const regions = () => [
  ...document.querySelectorAll<HTMLElement>('[role="status"], [role="alert"], [aria-live]'),
];
/** What the live regions say. */
export const news = () => regions().map(words).filter(Boolean).join(" ");
/** The banner with these words. */
export const bannerOf = (text: RegExp) => regions().find((one) => text.test(words(one)));
/** Every button that sends something. */
export const SENDING = ["Save draft", "Send by email", "Mark approved", "Mark declined"];
export const check = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
export const inCheck = (name: string) => {
  const panel = check();
  return panel ? named(panel, name) : undefined;
};
/** Picks "By phone" and the like, whether a radio, a label or a button. */
export async function pickWay(name: string) {
  const found = [
    ...(check()?.querySelectorAll<HTMLElement>('label, button, [role="radio"]') ?? []),
  ].find((one) => words(one) === name);
  await press(found);
}

export async function press(target: HTMLElement | null | undefined) {
  if (!target) throw new Error("Nothing to press");
  act(() => target.click());
  await settle();
}
export const link = (name: string) =>
  [...host.querySelectorAll("a")].find((one) => words(one) === name);

export type FieldName = "text" | "quantity" | "price" | "taxPercent" | "validDays" | "note";
export const fields = (name: FieldName) => [
  ...host.querySelectorAll<HTMLInputElement>(`[name="${name}"]`),
];
export function field(name: FieldName, at = 0): HTMLInputElement {
  const found = fields(name)[at];
  if (!found) throw new Error(`No field ${name} ${at}`);
  return found;
}
/** What the field says is wrong, as a screen reader finds it; "" when nothing is. */
export const errorOf = (input: HTMLElement) =>
  input.getAttribute("aria-invalid") === "true"
    ? words(document.getElementById(input.getAttribute("aria-describedby") ?? ""))
    : "";
export const values = (name: FieldName) => fields(name).map((one) => one.value);

export async function type(name: FieldName, text: string, at = 0) {
  const input = field(name, at);
  const proto = input.tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement;
  const set = Object.getOwnPropertyDescriptor(proto.prototype, "value")?.set;
  act(() => {
    set?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

/** Types one item into the empty form. */
export async function fillItem(text: string, quantity: string, price: string, at = 0) {
  await type("text", text, at);
  await type("quantity", quantity, at);
  await type("price", price, at);
}
