// The web Insights pages (B440) in happy-dom: a fake API and signed in person, one month, tech pay
// and archive, and ways to find and press things. Never shipped. A test file mocks the api and the
// auth door with `fakeApi` and `fakeAuth` from here, and passes the pages in.
// Assumed markup: a strip is a list of <dt> labels, each followed by its value and optional line; a
// card is a <section> its <h2> names; its rows are <li>; a table is `DataTable` (a row's first
// button is its open button; under 900 px each row is an <li>); the month menu is `Menu`.
import { type HistoryMonth, type MonthNumbers, type TechPay, XLSX_MIME_TYPE } from "@jovi/shared";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act, type ReactNode, useSyncExternalStore } from "react";
import { createRoot, type Root } from "react-dom/client";
import { vi } from "vitest";
import type { LinkComponent, LinkProvider } from "../src/features/ui";
import { finishedValue, moneyValue, novemberOf142 } from "./owner-insights.fake";
import { callAgainValue, returningValue } from "./returning-customers.fake";

export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const B = "0193b6a0-7c00-7000-8000-00000000000b";
export const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
export const BEA = "0193b6a0-7c00-7000-8000-0000000000a4";
export const OWNER = ["analytics.view_all", "job.view_all", "export.run"];
const CHICAGO = "America/Chicago";

type Body = Record<string, unknown>;
type Input = Record<string, Body>;
type Answers = Record<string, (input: Input) => unknown>;

export const ok = (value: unknown) => ({ ok: true, value });
export const failed = (code: string) => ({ ok: false, error: { code } });
export const never = () => new Promise(() => undefined);

/** November 2026 against October: revenue and cancel rate are good news, jobs bad, profit the same. */
const NOVEMBER: MonthNumbers = {
  revenueCents: 1842000,
  jobsDone: 142,
  jobsCanceled: 6,
  averageCents: 12972,
  cancelRateBasisPoints: 420,
  businessProfitCents: 987000,
  earningsCents: null,
};
const BEFORE: MonthNumbers = {
  ...NOVEMBER,
  revenueCents: 1644600,
  jobsDone: 150,
  // No value to compare: no change line.
  averageCents: null,
  cancelRateBasisPoints: 590,
};

const monthOf = (input: Input) =>
  typeof input.query?.month === "string" ? input.query.month : "2026-11";

export const monthValue = (month: string, current: Partial<MonthNumbers> = {}) => ({
  timeZone: CHICAGO,
  month,
  scope: "business",
  current: { ...(month === "2026-11" ? NOVEMBER : BEFORE), ...current },
  previous: BEFORE,
  myMonth: null,
});

/** The total is not the sum of the lines: the app must show it as answered. */
export const payValue = (month: string): TechPay => ({
  timeZone: CHICAGO,
  month,
  techs: [
    {
      techId: BEA,
      name: "Bea",
      jobsDone: 1,
      revenueCents: 4000,
      partsPaidBackCents: 5000,
      shareCents: -350,
    },
    {
      techId: DANI,
      name: "Dani",
      jobsDone: 58,
      revenueCents: 3624000,
      partsPaidBackCents: 12000,
      shareCents: 334400,
    },
  ],
  total: { jobsDone: 1300, revenueCents: 7928000, partsPaidBackCents: 20000, shareCents: 1354900 },
});

const archived = (month: string, parts: Partial<HistoryMonth> = {}): HistoryMonth => ({
  month,
  revenueCents: 1500000,
  jobsDone: 120,
  averageCents: 12500,
  businessProfitCents: 800000,
  earningsCents: null,
  settlement: "closed",
  ...parts,
});

export const historyValue = (
  months: HistoryMonth[] = [
    archived("2026-12", { revenueCents: 600000, settlement: "open" }),
    archived("2026-11", {
      revenueCents: 1842000,
      businessProfitCents: 987000,
      jobsDone: 142,
      averageCents: 12972,
    }),
    archived("2026-10", { revenueCents: 1644600 }),
    archived("2025-12", { revenueCents: 1000000 }),
  ],
) => ({
  timeZone: CHICAGO,
  scope: "business",
  years: [
    { year: 2026, revenueCents: 4086600, jobsDone: 382 },
    { year: 2025, revenueCents: 1000000, jobsDone: 120 },
  ],
  months,
});

export const emptyHistory = () =>
  historyValue([
    archived("2026-12", {
      revenueCents: 0,
      businessProfitCents: 0,
      jobsDone: 0,
      averageCents: null,
    }),
  ]);

const file = (businessId: unknown) => ({
  fileBase64: "UEsDBA==",
  mimeType: XLSX_MIME_TYPE,
  jobs: 142,
  totals: [{ businessId, jobs: 142, amountCents: 1842000 }],
});

/** A queued export that is building. */
export const buildingExport = (id: unknown, businessId: unknown) => ({
  id,
  businessId,
  state: "building",
  jobs: 2480,
  createdAt: "2026-12-15T18:00:00.000Z",
  readyAt: null,
  expiresAt: null,
});

const usual: Answers = {
  getMonthInsights: (input) => ok(monthValue(monthOf(input))),
  getOwnerInsights: (input) => ok(finishedValue(monthOf(input), novemberOf142)),
  getMoneyToActOn: () => ok(moneyValue()),
  getReturningCustomers: (input) => ok(returningValue(monthOf(input))),
  listCallAgain: () => ok(callAgainValue()),
  listBalances: () => ok({ balances: [] }),
  listMembers: () => ok({ members: [] }),
  listMyBusinesses: () =>
    ok({
      businesses: [
        { id: A, name: "Bright Home", owner: true, features: [] },
        { id: B, name: "Key Pro", owner: true, features: [] },
      ],
    }),
  getTechPay: (input) => ok(payValue(monthOf(input))),
  listHistoryMonths: () => ok(historyValue()),
  searchJobs: ({ body }) =>
    ok({
      items: [],
      nextCursor: null,
      totals: [{ businessId: body?.businessId, jobs: 142, amountCents: 1842000 }],
    }),
  exportJobs: ({ body }) => ok(file(body?.businessId)),
  exportCompare: ({ body }) =>
    ok({ ...file(body?.businessId), month: body?.month, with: body?.with }),
  exportTechPay: ({ body }) =>
    ok({
      fileBase64: "UEsDBA==",
      mimeType: XLSX_MIME_TYPE,
      month: body?.month,
      techs: 2,
      total: payValue("2026-11").total,
    }),
  queueJobsExport: ({ body }) => ok({ export: buildingExport(body?.id, body?.businessId) }),
  getExport: ({ params, query }) =>
    ok({ export: buildingExport(params?.exportId, query?.businessId), link: null }),
};

export const api = {
  /** Every call, in order. */
  sent: [] as { id: string; input: Input }[],
  /** Answers by route id; `usual` stands unless a test sets its own. */
  answers: {} as Answers,
};
/** What was sent to a route: its body, or its query for a read. */
export const sentTo = (id: string) =>
  api.sent.filter((one) => one.id === id).map(({ input }) => input.body ?? input.query);

export const fakeApi = {
  getApi: () => ({
    call: async (route: { id: string }, input: Input) => {
      api.sent.push({ id: route.id, input });
      const answer = api.answers[route.id] ?? usual[route.id];
      return answer ? answer(input) : failed("internal");
    },
  }),
};

// The signed in person's businesses as a small store, like the real useBusinesses.
const auth = {
  businesses: {} as Record<string, string[]>,
  userId: "0193b6a0-7c00-7000-8000-0000000000a0",
  listeners: new Set<() => void>(),
};
const subscribe = (listener: () => void) => {
  auth.listeners.add(listener);
  return () => auth.listeners.delete(listener);
};
export const fakeAuth = {
  useBusinesses: () => useSyncExternalStore(subscribe, () => auth.businesses),
  useUserId: () => auth.userId,
};
/** Before a page opens: whose businesses these are. */
export const signIn = (businesses: Record<string, string[]>, userId = auth.userId) => {
  auth.userId = userId;
  auth.businesses = businesses;
};
/** The business in view changes on the shown page, with no new mount. */
export async function changeBusinesses(next: Record<string, string[]>) {
  await act(async () => {
    auth.businesses = next;
    for (const listener of auth.listeners) listener();
  });
  await settle();
}

// ---- The page ----

type Page = () => ReactNode;
/** `LinkProvider` comes in too: this file can't import the mocked api's readers. */
export type Pages = {
  month: Page;
  history: Page;
  compare: Page;
  /** One tech's page (B460); its route's param is `techId`. */
  tech?: Page;
  /** Customers who come back (B465). */
  customers?: Page | undefined;
  /** Around every page, where the app's shell is. */
  shell?: (page: ReactNode) => ReactNode;
  LinkProvider: typeof LinkProvider;
};

const RouterLink: LinkComponent = ({ href, ...rest }) => <Link to={href} {...rest} />;

function makeRouter(pages: Pages, url: string) {
  const top = createRootRoute({
    component: () => (
      <pages.LinkProvider value={RouterLink}>
        {pages.shell ? pages.shell(<Outlet />) : <Outlet />}
      </pages.LinkProvider>
    ),
  });
  const at = (path: string, component: Page) =>
    createRoute({ getParentRoute: () => top, path, component });
  return createRouter({
    routeTree: top.addChildren([
      at("/insights", pages.month),
      at("/insights/history", pages.history),
      at("/insights/compare", pages.compare),
      ...(pages.tech ? [at("/insights/techs/$techId", pages.tech)] : []),
      ...(pages.customers ? [at("/insights/customers", pages.customers)] : []),
      at("/jobs", () => <h1>Jobs</h1>),
      at("/money", () => <h1>Money</h1>),
    ]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
}

let host: HTMLElement;
let root: Root;
let client: QueryClient;
let router: ReturnType<typeof makeRouter>;
let online = true;
/** The files the download caught, by name. */
export const downloads: string[] = [];

export const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

/** Longer than the client's 3 more tries of a 500 (1, 2 and 4 s). */
export async function longWait() {
  for (let i = 0; i < 9; i += 1) await act(() => vi.advanceTimersByTimeAsync(1_000));
}

/** Every answer of this route waits, in order; `answer(n)` lets the nth go (from 0). */
export function hold(id: string) {
  const waiting: ((answer: unknown) => void)[] = [];
  api.answers[id] = () => new Promise((resolve) => waiting.push(resolve));
  return (n: number, answer: unknown) => {
    const go = waiting[n];
    if (!go) throw new Error(`${id} was asked ${waiting.length} times, not ${n + 1}`);
    go(answer);
  };
}

/** What the page shows at every change while `go` lands. Not in `act`, which would hide a flash. */
export async function drawsOf(go: () => unknown) {
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const draws: string[] = [];
  const watcher = new MutationObserver(() => draws.push(shown()));
  watcher.observe(document.body, { childList: true, subtree: true, characterData: true });
  env.IS_REACT_ACT_ENVIRONMENT = false;
  go();
  for (let i = 0; i < 5; i += 1) await vi.advanceTimersByTimeAsync(5);
  env.IS_REACT_ACT_ENVIRONMENT = true;
  watcher.disconnect();
  await settle();
  return [...draws, shown()].join("\n");
}

/** `first`, then `next` a number of steps (microtasks) later: both in one tick, no timer runs between. */
export async function sameTick(first: () => void, steps: number, next: () => void) {
  first();
  for (let i = 0; i < steps; i += 1) await null;
  next();
}

export function startPage() {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });
  vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
  api.sent.length = 0;
  api.answers = {};
  downloads.length = 0;
  signIn({ [B]: OWNER, [A]: OWNER });
  online = true;
  onlineManager.setOnline(true);
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => online);
  URL.createObjectURL = vi.fn(() => "blob:jovi/1");
  URL.revokeObjectURL = vi.fn();
  // Only the download's link is caught; other links still move through the router.
  const click = HTMLAnchorElement.prototype.click;
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    if (this.download) downloads.push(this.download);
    else click.call(this);
  });
  freshPage();
}

const onlyOnce = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

/** A new empty page with nothing held; on the app's own client when it is given. */
export function freshPage(next = onlyOnce()) {
  if (host) closePage();
  client = next;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
}

function closePage() {
  act(() => root.unmount());
  host.remove();
}

export async function endPage() {
  await goOnline();
  closePage();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
}

export async function openPage(pages: Pages, url: string) {
  router = makeRouter(pages, url);
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
  });
  await settle();
}

export const url = () => router.state.location.href;
/** The shown page moves to another URL, as Back or a link in the app does. */
export async function goTo(next: string) {
  act(() => router.history.push(next));
  await settle();
}

/** The browser's Back. */
export async function goBack() {
  await act(async () => router.history.back());
  await settle();
}

async function setOnline(next: boolean) {
  online = next;
  onlineManager.setOnline(next);
  act(() => {
    window.dispatchEvent(new Event(next ? "online" : "offline"));
  });
  await settle();
}
export const goOffline = () => setOnline(false);
export const goOnline = () => setOnline(true);

export async function reload() {
  await act(async () => {
    await client.invalidateQueries();
  });
  await settle();
}

export async function press(target: Element | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => (target as HTMLElement).click());
  await settle();
}

/** A key on what has the focus, as the browser sends it. */
export async function key(name: string) {
  act(() => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }),
    );
  });
  await settle();
}

// ---- What shows ----

export const words = (one: Element) => one.textContent?.replace(/\s+/g, " ").trim() ?? "";
export const shown = () => words(document.body);
/** The texts an element shows, one per piece, without what is hidden from screen readers. */
export function texts(one: Element | null | undefined): string[] {
  if (!one || one.getAttribute("aria-hidden") === "true") return [];
  return [...one.childNodes].flatMap((node) => {
    if (node.nodeType === Node.ELEMENT_NODE) return texts(node as Element);
    const text = node.textContent?.replace(/\s+/g, " ").trim() ?? "";
    return text ? [text] : [];
  });
}
export const read = (one: Element | null | undefined) => texts(one).join(" ");

export const title = () => read(document.querySelector("h1"));
export const button = (name: string, within: ParentNode = document) =>
  [...within.querySelectorAll("button")].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
export const linkNamed = (name: string) =>
  [...document.querySelectorAll<HTMLAnchorElement>("a[href]")].find(
    (one) => (one.getAttribute("aria-label") ?? words(one)) === name,
  );
export const banner = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="alert"], [role="status"]')].find((one) =>
    words(one).includes(text),
  );
export const isAbove = (first: Element | undefined, second: Element | undefined) =>
  Boolean(
    first && second && first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  );

/** A strip number: its value and, when there is one, the line under it. */
export const stat = (label: string, within: ParentNode = document) => {
  const term = [...within.querySelectorAll("dt")].find((one) => words(one) === label);
  return term ? [...(term.parentElement?.children ?? [])].slice(1).map(words) : undefined;
};
/** The page's number strip (its first number reads Charged), never the payroll's or a chart's. */
export const strip = () =>
  [...document.querySelectorAll("dl")].find((one) => {
    const labels = [...one.querySelectorAll("dt")].map(words);
    return labels[0] === "Charged" && labels.includes("Jobs done");
  });

// v4 Insights (B460). Assumed markup: a card is a <section> with one <h2>. Its first words are its
// topic ("Job types"), its <h2> is what it says; with nothing to say the topic is the <h2>. Its
// rows are the <tbody> rows of a table, else its <li>s.

/** The card of a topic. */
export const topic = (name: string) =>
  [...document.querySelectorAll("section")].find((one) => texts(one)[0] === name);
/** What a card says: its heading. */
export const says = (name: string) => read(topic(name)?.querySelector("h2"));
export const topicRows = (name: string) => {
  const inTable = [...(topic(name)?.querySelectorAll("tbody tr") ?? [])];
  return inTable.length > 0 ? inTable : [...(topic(name)?.querySelectorAll("li") ?? [])];
};
export const topicRow = (name: string, text: string) =>
  topicRows(name).find((one) => texts(one).some((part) => part === text));
/** The card with the money kept: the page's first. */
export const keptCard = () => document.querySelector("section") ?? undefined;
const stripItem = (label: string) =>
  [...(strip()?.children ?? [])].find((one) => words(one.querySelector("dt") ?? one) === label);
/** The words of a strip number's bars, one per month. */
export const numberMonths = (label: string) =>
  [...(stripItem(label)?.querySelectorAll("li") ?? [])].map(read);
/** A strip number's value and line, without its bars. */
export const number = (label: string) => {
  const item = stripItem(label);
  const months = numberMonths(label);
  return item
    ? texts(item)
        .slice(1)
        .filter((text) => !months.includes(text))
    : undefined;
};
/** The button (or link) for the month before or after the shown one. */
export const arrow = (way: "earlier" | "later") => {
  const name = way === "earlier" ? /\b(earlier|previous)\b/i : /\b(later|next)\b/i;
  return [...document.querySelectorAll<HTMLElement>("button, a")].find((one) =>
    name.test(one.getAttribute("aria-label") ?? ""),
  );
};
export const isArrowOff = (one: HTMLElement | undefined) =>
  one?.hasAttribute("disabled") || one?.getAttribute("aria-disabled") === "true";
/** The month the month button shows. */
export const shownMonth = () => words(menuButtons()[0] ?? document.createElement("p"));

/** The <section> its <h2> names. */
export const card = (name: string) =>
  [...document.querySelectorAll("section")].find((one) => {
    const heading = one.querySelector("h2");
    return (
      heading !== null &&
      words(heading) === name &&
      (one.getAttribute("aria-labelledby") ?? "") === heading.id &&
      heading.id !== ""
    );
  });
export const cardRows = (name: string) => [...(card(name)?.querySelectorAll("li") ?? [])];
export const rowIn = (name: string, text: string) =>
  cardRows(name).find((one) => texts(one).includes(text));

/** The payroll part of the page: the biggest box with its title and no other title. */
export const payroll = () => {
  const heading = [...document.querySelectorAll("h2")].find(
    (one) => words(one) === "Monthly technician payroll",
  );
  let box: Element | undefined = heading?.parentElement ?? undefined;
  while (box?.parentElement && box.parentElement.querySelectorAll("h1, h2").length === 1) {
    box = box.parentElement;
  }
  return box;
};

export const table = (within: ParentNode | undefined = document) =>
  within?.querySelector("table") ?? undefined;
/** The table's rows, without its labels and bands. */
export const tableRows = (within: ParentNode | undefined = document) =>
  [...(within?.querySelectorAll<HTMLElement>("tbody tr") ?? [])].filter((one) =>
    one.querySelector("td"),
  );
export const cells = (row: Element | undefined) =>
  [...(row?.querySelectorAll("td") ?? [])].map(read);
export const tableRow = (name: string, within: ParentNode | undefined = document) =>
  tableRows(within).find((one) => cells(one)[0] === name);
export const openButton = (row: Element | undefined) => row?.querySelector("button") ?? undefined;

export const radios = () => [...document.querySelectorAll<HTMLElement>('[role="radio"]')];
export const radio = (name: string) => radios().find((one) => words(one) === name);
export const picked = () =>
  radios()
    .filter((one) => one.getAttribute("aria-checked") === "true")
    .map(words);

export const menuButtons = () => [
  ...document.querySelectorAll<HTMLElement>('button[aria-haspopup="menu"]'),
];
export const menu = () => document.querySelector<HTMLElement>('[role="menu"]');
export const menuItems = () => [
  ...(menu()?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? []),
];
export const menuItem = (name: string) => menuItems().find((one) => words(one) === name);

/** A `Button` or `ButtonLink` of `@jovi/ui/web` with the secondary look. */
export const isSecondary = (one: Element | undefined) =>
  Boolean(
    one?.classList.contains("rounded-full") && one.classList.contains("border-border-strong"),
  );

/** Good news is green, bad news red, no news neither. */
export function news(one: Element | undefined | null) {
  const classes = one?.getAttribute("class") ?? "";
  if (/\btext-(money-positive|status-success)\b/.test(classes)) return "good";
  if (/\btext-(money-negative|status-danger)\b/.test(classes)) return "bad";
  return one ? "none" : undefined;
}
/** The element that holds exactly this text. */
export const holding = (text: string, within: ParentNode | undefined = document) =>
  [...(within?.querySelectorAll("*") ?? [])].find(
    (one) => one.children.length === 0 && words(one) === text,
  );

/**
 * What a screen reader can say of a part: its texts, its names and its descriptions. A link's name
 * replaces the texts in it, so words inside a named link are not heard.
 */
export function heard(one: Element | undefined | null): string[] {
  if (!one || one.getAttribute("aria-hidden") === "true") return [];
  const named = one.getAttribute("aria-label");
  const about = (one.getAttribute("aria-describedby") ?? "")
    .split(/\s+/)
    .flatMap((id) => (id ? texts(document.getElementById(id)) : []));
  const extra = [one.getAttribute("aria-description"), named && one.getAttribute("title")];
  const own = [named, ...extra, ...about].filter((text): text is string => Boolean(text));
  if (named && ["A", "BUTTON"].includes(one.tagName)) return own;
  if (one.getAttribute("role") === "img") return own;
  const inside = [...one.childNodes].flatMap((node) =>
    node.nodeType === Node.ELEMENT_NODE
      ? heard(node as Element)
      : (node.textContent?.trim() ?? "") || [],
  );
  return [...own, ...inside];
}

/** The words name the value: "58 jobs", "Revenue $36,240.00". */
export function names(text: string, label: string, value: string) {
  const plain = (part: string) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const [a, b] = [plain(label), plain(value)];
  return new RegExp(`${a}[\\s:·]*${b}(?![\\d,])|(?<![\\d,.$])${b}[\\s·]*${a}`, "i").test(text);
}

/** One column of Compare's table by its title: each number's label with its cell. */
export const compared = (title: string): [string, HTMLElement][] => {
  const heads = [...document.querySelectorAll('thead th[scope="col"]')];
  const at = heads.findIndex((one) => one.querySelector("span")?.textContent === title);
  if (at < 0) return [];
  return [...document.querySelectorAll("tbody tr")].flatMap((row) => {
    const label = row.querySelector('th[scope="row"]')?.textContent ?? "";
    const cell = row.querySelectorAll<HTMLElement>("td")[at];
    return cell ? [[label, cell] as [string, HTMLElement]] : [];
  });
};
