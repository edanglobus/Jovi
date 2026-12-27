// Spec: agent-os/specs/2026-12-15-0030-web-jobs-table (Search, Quick views and filters, Paging,
// Job drawer, States, Permissions) and agent-os/specs/2026-12-15-0100-web-jobs-reset (B158). The whole page with its hooks in happy-dom: what it asks the
// API as the owner types and presses. No network: getApi is a fake; the signed in person is a fake.
// Dates: Tuesday 2026-12-15 in America/Chicago (CST, UTC-6); Nov 1 2026 00:00 is still CDT (UTC-5).
// Assumed markup: the search box is an <input> with placeholder "Search jobs, customers, or
// addresses"; the views are radios (`Segmented`, B345); every filter choice is a button with
// `aria-pressed`; "Filters" opens the Filter jobs drawer, the shared Drawer (role="dialog", title
// "Filter jobs") with group names Date, Status, Technician, Payment and buttons This week, This
// month, Last month, Open, Done, Canceled, one per tech, Cash, Card, Check, Zelle, Venmo, "Reset",
// "Show N jobs"; the active date chip has a button with aria-label "Remove This week" (×); body
// rows are `<tr>`, and a row's first button is its open button (`aria-current` when open).
// B345 (agent-os/specs/2026-12-22-2006-web-jobs-v4) moved the table, views and paging tests to
// jobs-table, jobs-filters and jobs-older.dom.test.tsx.
// B374 (agent-os/specs/2026-12-23-0011-web-side-panel-job): the drawer is the shared panel. Its title
// is the customer, Choose a tech is Assign on each tech, Timeline is History (newest first).
import { getCalendar, type JobListItem, type JobSearch, searchJobsTable } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tablePage } from "../../../../test/jobs-table.fake";
import { JobsPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a1";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const NAOMI = "0193b6a0-7c00-7000-8000-0000000000a4";
const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000c1";

type Answer = { ok: true; value: unknown } | { ok: false; error: { code: string } };

const api = vi.hoisted(() => ({
  searched: [] as Record<string, unknown>[],
  calendarAsked: [] as Record<string, unknown>[],
  routes: [] as unknown[],
  inputs: [] as unknown[],
  search: (_body: Record<string, unknown>): unknown => undefined,
  /** Replaces the calendar's answer (a slow or failed calendar); null answers Chicago. */
  calendar: null as null | (() => unknown),
  detailAsked: [] as Record<string, unknown>[],
  /** The job detail's answer (B157); null keeps it loading, so the row's part shows. */
  detail: null as null | (() => unknown),
  /** B255: answers of sendOffers, getFreeTechs and assignJob by route id, and what was sent. */
  answers: {} as Record<string, (input: Record<string, unknown>) => unknown>,
  sent: [] as { id: string; params: unknown; query: unknown; body: unknown }[],
}));
/** What the API always sends in a detail, for the tests that name only their own fields. */
const DETAIL = {
  status: "accepted",
  urgent: false,
  leadSource: null,
  durationMinutes: 60,
  jobType: {
    name: "Water heater repair",
    icon: "wrench",
    priceMinCents: null,
    priceMaxCents: null,
    durationMinutes: 60,
  },
  techId: null,
  techName: null,
  quotedPriceCents: null,
  jobPercent: null,
  customer: null,
  customFieldList: [],
  timeline: [],
  openOffers: [],
  declinedTechIds: [],
  givenBack: null,
};
/** The job detail's fake answer (B157), apart so the fake call stays simple. */
async function detailAnswer(input: Record<string, Record<string, unknown>>) {
  api.detailAsked.push({ ...input.params, ...input.query });
  if (!api.detail) return new Promise(() => undefined);
  const answer = (await api.detail()) as { ok: boolean; value?: { job: object } };
  return answer.value ? { ok: true, value: { job: { ...DETAIL, ...answer.value.job } } } : answer;
}
/** B255: an action's fake answer (sendOffers, getFreeTechs, assignJob), kept with what was sent. */
function actionAnswer(id: string, input: Record<string, Record<string, unknown>>) {
  api.sent.push({ id, params: input.params, query: input.query, body: input.body });
  return api.answers[id]?.(input);
}
/** The table's fake answer, as the test's `api.search` says; no other route is known. */
function searchAnswer(id: string | undefined, input: Record<string, Record<string, unknown>>) {
  if (id !== "searchJobsTable") return { ok: false, error: { code: "not_found" } };
  api.searched.push(input.body ?? {});
  return api.search(input.body ?? {});
}
/** The calendar's fake answer (time zone and techs), apart so the fake call stays simple. */
function calendarAnswer(input: Record<string, Record<string, unknown>>) {
  api.calendarAsked.push(input.query ?? {});
  if (api.calendar) return api.calendar();
  return {
    ok: true,
    value: {
      timeZone: "America/Chicago",
      from: input.query?.from,
      days: 1,
      techs: [
        { id: CARLOS, name: "Carlos" },
        { id: DANI, name: "Dani" },
      ],
      jobs: [],
    },
  };
}
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Record<string, Record<string, unknown>>) => {
      api.routes.push(route);
      api.inputs.push(input);
      if (route.id === "getCalendar") return calendarAnswer(input);
      if (route.id === "getJobDetail") return detailAnswer(input);
      // B266: the chip names a job type from the business's own list.
      if (route.id === "listJobTypes") return { ok: true, value: { jobTypes: [] } };
      if (route.id && route.id in api.answers) return actionAnswer(route.id, input);
      return searchAnswer(route.id, input);
    },
  }),
}));
const auth = vi.hoisted(() => ({
  businesses: {} as Record<string, string[]>,
  /** B227: the signed-in person's id, from the auth door. */
  userId: null as string | null,
}));
vi.mock("../../auth", () => ({
  useBusinesses: () => auth.businesses,
  useUserId: () => auth.userId,
}));

let next = 0;
const job = (parts: Partial<JobListItem> = {}): JobListItem => {
  next += 1;
  return {
    id: `0193b6a0-7c00-7000-8000-${String(next).padStart(12, "0")}`,
    businessId: A,
    number: 1001,
    status: "accepted",
    urgent: false,
    jobType: { name: "Car lockout", icon: "car" },
    customerId: CUSTOMER,
    customerName: "Jordan Lee",
    address: "1 Main St",
    techId: NAOMI,
    techName: "Naomi",
    start: "2026-12-15T16:00:00.000Z",
    closedAt: null,
    amountCents: null,
    paymentMethod: null,
    unpaidInvoice: null,
    ...parts,
  };
};

const pageOf = (
  items: JobListItem[],
  jobs = items.length,
  nextCursor: string | null = null,
): Answer => ({ ok: true, value: tablePage(items, { totals: { jobs }, nextCursor }) });

/** Two pages of a 40 job list, page two on cursor "c2". One row each: every press draws them again (B446). */
const fortyJobs = () => {
  const first = job({ jobType: { name: "Job 1", icon: "key" } });
  const older = job({ jobType: { name: "Job 26", icon: "key" } });
  return (body: Record<string, unknown>) =>
    body.cursor === "c2" ? pageOf([older], 40) : pageOf([first], 40, "c2");
};

let host: HTMLElement;
let root: Root;

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

// Noon in Chicago on Tuesday 2026-12-15.
const TUESDAY = "2026-12-15T18:00:00Z";

async function open(now = TUESDAY) {
  vi.setSystemTime(new Date(now));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <JobsPage />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const words = (one: Element) => one.textContent?.replace(/\s+/g, " ").trim() ?? "";
const buttonsIn = (scope: ParentNode) => [...scope.querySelectorAll("button")];
const named = (scope: ParentNode, name: string) =>
  buttonsIn(scope).find((one) => words(one) === name || one.getAttribute("aria-label") === name);
const button = (name: string) => named(document, name);
const view = (name: string) =>
  [...host.querySelectorAll<HTMLElement>('[role="radio"]')].find((one) =>
    words(one).startsWith(name),
  );
/** The row's open button: the keyboard way in. */
const openButton = (row: Element | undefined) => row?.querySelector("button") ?? null;
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const inDialog = (name: string) => {
  const panel = dialog();
  return panel ? named(panel, name) : undefined;
};
const searchBox = () =>
  host.querySelector<HTMLInputElement>('input[placeholder="Search jobs, customers, phone"]');
const rowOf = (text: string) =>
  [...host.querySelectorAll<HTMLTableRowElement>("tbody tr")].find((row) =>
    words(row).includes(text),
  );
/** A job number as shown ("#" and the number): built, never written, so the raw hex color
 * check skips it (learnings, PR 280). */
const jobNumber = (n: number) => `#${n}`;
const shown = () => document.body.textContent?.replace(/\s+/g, " ") ?? "";
const lastSearch = () => api.searched.at(-1) ?? {};
const at = (iso: unknown) => Date.parse(String(iso));

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

function type(text: string) {
  const input = searchBox();
  if (!input) throw new Error("no search box");
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setValue?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function wait(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function key(target: Element, name: string) {
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }),
    );
  });
}

async function openFilters() {
  await press(button("Filters"));
}

beforeEach(() => {
  vi.useFakeTimers();
  api.searched.length = 0;
  api.calendarAsked.length = 0;
  api.routes.length = 0;
  api.inputs.length = 0;
  api.search = () => pageOf([job()]);
  api.calendar = null;
  api.detailAsked.length = 0;
  api.detail = null;
  api.answers = {};
  api.sent.length = 0;
  // Two businesses giving `job.view_all`; the page shows the first by id (A).
  auth.businesses = { [B]: ["job.view_all"], [A]: ["job.view_all"] };
  auth.userId = null;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("jobs page search", () => {
  it('Given the owner types "5551", when 250 ms pass with no other key, then the search is asked once with `q` "5551"', async () => {
    await open();

    type("5551");
    await wait(240);
    const early = api.searched.filter((body) => body.q === "5551").length;
    await wait(20);
    await settle();

    expect(early).toBe(0);
    expect(api.searched.filter((body) => body.q === "5551")).toHaveLength(1);
  });

  it('Given the owner types "Belm" then "Belmont" within 250 ms, when the debounce ends, then only `q` "Belmont" is asked', async () => {
    await open();

    type("Belm");
    await wait(100);
    type("Belmont");
    await wait(300);
    await settle();

    expect(api.searched.filter((body) => body.q === "Belm")).toHaveLength(0);
    expect(api.searched.filter((body) => body.q === "Belmont")).toHaveLength(1);
  });

  it('Given the search box holds " a " (one character after trimming), when the search is asked, then it has no `q`', async () => {
    await open();

    type(" a ");
    await wait(300);
    await settle();

    expect(searchBox()?.value).toBe(" a ");
    expect(api.searched.length).toBeGreaterThan(0);
    expect(api.searched.every((body) => !("q" in body))).toBe(true);
  });

  it("Given a search text, when the page asks, then the text is in the POST body and never in the page URL", async () => {
    await open();

    type("Belmont");
    await wait(300);
    await settle();

    const index = api.searched.findIndex((body) => body.q === "Belmont");
    const asked = api.inputs.filter((_, i) => api.routes[i] === searchJobsTable);
    expect(index).toBeGreaterThan(-1);
    expect(searchJobsTable.method).toBe("post");
    expect(
      asked.every(
        (input) => !JSON.stringify((input as { query?: unknown }).query ?? {}).includes("Belmont"),
      ),
    ).toBe(true);
    expect(window.location.href).not.toContain("Belmont");
  });
});

describe("jobs page quick views and filters", () => {
  it("Given the page opens, when the first search is asked, then it has `businessId`, `limit` 25 and no status filter, and All jobs is the active view", async () => {
    await open();

    const first = api.searched[0] as JobSearch | undefined;

    expect(first?.businessId).toBe(A);
    expect(first?.limit).toBe(25);
    expect(first && "statuses" in first).toBe(false);
    expect(view("All jobs")?.getAttribute("aria-checked")).toBe("true");
  });

  it("Given the owner picks Status Open, when the search is asked, then `statuses` is `new, offered, accepted, on_the_way, arrived` and no quick view is active", async () => {
    await open();
    await openFilters();

    await press(inDialog("Open"));

    expect(lastSearch().statuses).toEqual(["new", "offered", "accepted", "on_the_way", "arrived"]);
    for (const name of ["All jobs", "Needs you", "In progress", "Canceled"]) {
      expect(view(name)?.getAttribute("aria-checked")).toBe("false");
    }
  });

  it("Given the owner picks tech Dani, Payment Cash and Date This month together, when the search is asked, then the body holds `techIds` [Dani], `paymentMethods` [cash] and `from`/`to` of the month, all in one request", async () => {
    await open();
    await openFilters();

    await press(inDialog("Dani"));
    await press(inDialog("Cash"));
    await press(inDialog("This month"));

    const body = lastSearch();
    expect(body.techIds).toEqual([DANI]);
    expect(body.paymentMethods).toEqual(["cash"]);
    expect(at(body.from)).toBe(Date.parse("2026-12-01T06:00:00Z"));
    expect(at(body.to)).toBe(Date.parse("2027-01-01T06:00:00Z"));
  });

  it("Given today is 2026-12-15 in America/Chicago, when Date This week is picked, then `from` is 2026-12-14T06:00:00Z and `to` is 2026-12-21T06:00:00Z", async () => {
    await open();
    await openFilters();

    await press(inDialog("This week"));

    expect(at(lastSearch().from)).toBe(Date.parse("2026-12-14T06:00:00Z"));
    expect(at(lastSearch().to)).toBe(Date.parse("2026-12-21T06:00:00Z"));
  });

  it("Given today is 2026-12-15 in America/Chicago, when This month or Last month is picked, then `from`/`to` are 2026-12-01T06:00Z to 2027-01-01T06:00Z, 2026-11-01T05:00Z to 2026-12-01T06:00Z, and no Today choice shows", async () => {
    await open();
    await openFilters();

    await press(inDialog("This month"));
    const month = lastSearch();
    await press(inDialog("Last month"));
    const last = lastSearch();

    expect([at(month.from), at(month.to)]).toEqual([
      Date.parse("2026-12-01T06:00:00Z"),
      Date.parse("2027-01-01T06:00:00Z"),
    ]);
    expect([at(last.from), at(last.to)]).toEqual([
      Date.parse("2026-11-01T05:00:00Z"),
      Date.parse("2026-12-01T06:00:00Z"),
    ]);
    expect(inDialog("Today")).toBeUndefined();
  });

  it("Given a date filter is on, when the chip row shows, then a chip with its name and × shows, and × removes the date filter", async () => {
    await open();
    await openFilters();
    await press(inDialog("This week"));
    await press(inDialog("Close"));

    const remove = button("Remove This week");
    const chipText = remove?.parentElement ? words(remove.parentElement) : "";
    await press(remove);

    expect(chipText).toContain("This week");
    expect("from" in lastSearch()).toBe(false);
    expect("to" in lastSearch()).toBe(false);
    expect(button("Remove This week")).toBeUndefined();
  });

  it("Given the calendar answers techs Carlos and Dani, when the filter drawer opens, then the Technician group lists Carlos and Dani", async () => {
    await open();

    await openFilters();

    expect(inDialog("Carlos")).toBeDefined();
    expect(inDialog("Dani")).toBeDefined();
  });

  it("Given Filters, when the owner presses it, then the Filter jobs drawer opens with Date, Status, Technician and Payment groups", async () => {
    await open();

    await openFilters();

    const text = words(dialog() as HTMLElement);
    for (const group of ["Filter jobs", "Date", "Status", "Technician", "Payment"]) {
      expect(text).toContain(group);
    }
    await press(inDialog("Close"));
    await settle();
    expect(dialog()).toBeNull();
  });

  it('Given filters are on, when the owner presses Reset, then every filter and the quick view go back to All jobs; given totals of 23, the drawer button reads "Show 23 jobs" and closes the drawer', async () => {
    api.search = () => pageOf([job()], 23);
    await open();
    await press(view("Canceled"));
    await openFilters();
    await press(inDialog("Dani"));
    await press(inDialog("Cash"));
    await press(inDialog("This week"));

    await press(inDialog("Reset"));

    const body = lastSearch();
    for (const field of ["statuses", "techIds", "paymentMethods", "from", "to", "q"]) {
      expect(field in body, field).toBe(false);
    }
    expect(view("All jobs")?.getAttribute("aria-checked")).toBe("true");
    await press(inDialog("Show 23 jobs"));
    await settle();
    expect(dialog()).toBeNull();
  });
});

describe("jobs page job drawer", () => {
  it('Given the table, when the owner clicks a row or presses Enter on its open button, then the job panel opens with the customer as title, the status, number, job type, the start in the business time zone, the address, and the tech (or "Needs a tech"), and the row shows selected', async () => {
    api.search = () =>
      pageOf([
        job({
          jobType: { name: "Drain cleaning", icon: "wrench" },
          customerName: "Alexandra Montgomery-Williams",
          address: "5925 Belmont Ave",
          start: "2026-12-16T03:30:00.000Z",
        }),
        job({
          status: "new",
          jobType: { name: "Rekey", icon: "key" },
          techId: null,
          techName: null,
        }),
      ]);
    api.detail = () => ({
      ok: true,
      value: {
        job: {
          techId: NAOMI,
          techName: "Naomi",
          customer: {
            id: CUSTOMER,
            name: "Alexandra Montgomery-Williams",
            phone: "+13475550190",
            address: "5925 Belmont Ave",
            notes: null,
          },
        },
      },
    });
    await open();

    await press(rowOf("Drain cleaning"));
    const panel = dialog();
    const title = panel?.querySelector("h2")?.textContent;
    const text = panel ? words(panel) : "";
    const selected = openButton(rowOf("Drain cleaning"))?.getAttribute("aria-current");
    await press(inDialog("Close"));
    // The second job's details are still loading: its head comes from the row.
    api.detail = null;
    // Enter on a button is a click; happy-dom does not turn the key into one.
    await press(openButton(rowOf("Rekey")));

    expect(title).toBe("Alexandra Montgomery-Williams");
    for (const part of [
      "Accepted",
      jobNumber(1001),
      "Drain cleaning",
      "Today, 9:30 PM",
      "5925 Belmont Ave",
      "Naomi",
    ]) {
      expect(text).toContain(part);
    }
    expect(selected).toBe("true");
    expect(dialog()?.querySelector("h2")?.textContent).toBe("Jordan Lee");
    expect(words(dialog() as HTMLElement)).toContain("Rekey");
    expect(words(dialog() as HTMLElement)).toContain("Needs a tech");
  });

  it("Given a done job, when its drawer shows, then it shows the amount, the payment method and the closed time", async () => {
    api.search = () =>
      pageOf([
        job({
          status: "done",
          jobType: { name: "Drain cleaning", icon: "wrench" },
          closedAt: "2026-12-15T20:10:00.000Z",
          amountCents: 24_500,
          paymentMethod: "cash",
        }),
      ]);
    api.detail = () => ({ ok: true, value: { job: { status: "done" } } });
    await open();

    await press(rowOf("Drain cleaning"));

    const text = words(dialog() as HTMLElement);
    expect(text).toContain("$245.00");
    expect(text).toContain("Cash");
    expect(text).toContain("Dec 15, 2:10 PM");
  });

  it("Given the drawer is open, when the owner presses Esc or ×, then it closes and focus goes back to the row's open button (DOM test)", async () => {
    api.search = () => pageOf([job({ jobType: { name: "Drain cleaning", icon: "wrench" } })]);
    await open();
    const opener = () => openButton(rowOf("Drain cleaning"));

    opener()?.focus();
    await press(opener());
    key(dialog() as HTMLElement, "Escape");
    await settle();
    const afterEsc = document.activeElement;
    const closed = dialog();
    await press(opener());
    await press(inDialog("Close"));

    expect(closed).toBeNull();
    expect(afterEsc).toBe(opener());
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(opener());
  });
});

describe("jobs page states", () => {
  it('Given the search failed, when the page shows, then "Jobs couldn\'t load" shows with its body and Try again, and Try again asks again', async () => {
    api.search = () => ({ ok: false, error: { code: "internal" } });
    await open();
    const before = api.searched.length;

    await press(button("Try again"));

    expect(shown()).toContain("Jobs couldn't load");
    expect(shown()).toContain("Your filters are still selected. Try loading this list again.");
    expect(api.searched.length).toBeGreaterThan(before);
  });

  it('Given a search or filter is on and no job matches, when the page shows, then "No jobs match these filters" shows with its body and Clear filters, and Clear filters asks with no filters', async () => {
    api.search = (body) => (body.q || body.statuses ? pageOf([]) : pageOf([job()]));
    await open();
    await press(view("Canceled"));
    type("zzz");
    await wait(300);
    await settle();

    const empty = shown();
    await press(button("Clear filters"));

    expect(empty).toContain("No jobs match these filters");
    expect(empty).toContain("Try another search or clear your filters to see more jobs.");
    const body = lastSearch();
    for (const field of ["statuses", "techIds", "paymentMethods", "from", "to", "q"]) {
      expect(field in body, field).toBe(false);
    }
    expect(searchBox()?.value).toBe("");
  });

  it('Given no filter or search is on and the business has no job, when the page shows, then the table keeps its heads, its first row is "Your first job goes here", the mascot is there once, and there is nothing to search or filter (B545, B559)', async () => {
    api.search = () => ({ ok: true, value: tablePage([], { allJobs: 0 }) });

    await open();

    const heads = [...document.querySelectorAll("th")].map((th) => th.textContent);
    expect(heads.slice(0, 5)).toEqual(["Customer and job", "When", "Tech", "Status", "Amount"]);
    expect(shown()).toContain("Your first job goes here");
    expect(shown()).toContain("When a customer calls, add the job and send it to a tech.");
    expect(shown()).toContain("Quiet. Too quiet.");
    const pictures = document.querySelectorAll('img[src*="mascot-asleep"]');
    expect([...pictures].map((one) => one.getAttribute("alt"))).toEqual([""]);
    expect(shown()).not.toMatch(/No jobs match these filters|Showing 0|\$0/);
    expect(searchBox()).toBeFalsy();
    expect(button("Clear filters")).toBeUndefined();
  });
});

describe("jobs page business time zone", () => {
  it("Given the calendar has not answered yet, when the page shows, then it shows loading and asks no search (no browser midnights)", async () => {
    api.calendar = () => new Promise(() => undefined);

    await open();
    await wait(1_000);

    expect(shown()).toContain("Loading jobs list…");
    expect(api.searched).toEqual([]);
  });

  it("Given the calendar failed, when the page shows, then the error state shows with Try again, no search is asked, and Try again asks the calendar again and then the search", async () => {
    api.calendar = () => ({ ok: false, error: { code: "internal" } });
    await open();

    expect(shown()).toContain("Jobs couldn't load");
    expect(api.searched).toEqual([]);
    const before = api.calendarAsked.length;

    api.calendar = null;
    await press(button("Try again"));

    expect(api.calendarAsked.length).toBeGreaterThan(before);
    expect(api.searched[0]?.businessId).toBe(A);
  });
});

describe("jobs page permissions", () => {
  it("Given a person with `job.view_all` in two businesses, when the page opens, then it asks the search and the calendar with the first business by id", async () => {
    await open();

    expect(api.searched[0]?.businessId).toBe(A);
    expect(api.calendarAsked[0]).toMatchObject({ businessId: A, days: 1 });
    expect(api.routes).toContain(getCalendar);
  });

  it('Given a person with no business giving `job.view_all`, when the page shows, then "No access to jobs" shows and nothing is asked', async () => {
    auth.businesses = { [A]: ["job.view_own"] };

    await open();
    await wait(1_000);

    expect(shown()).toContain("No access to jobs");
    expect(api.routes).toEqual([]);
  });

  it("Given business A's rows are shown, when the business in view changes to B, then A's rows are not kept while B's search loads", async () => {
    api.search = () => pageOf([job({ customerName: "Only In A" })]);
    vi.setSystemTime(new Date(TUESDAY));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const render = () =>
      act(() =>
        root.render(
          <QueryClientProvider client={client}>
            <JobsPage />
          </QueryClientProvider>,
        ),
      );
    render();
    await settle();
    expect(shown()).toContain("Only In A");

    api.search = () => new Promise(() => undefined);
    auth.businesses = { [B]: ["job.view_all"] };
    render();
    await settle();

    expect(api.searched.at(-1)?.businessId).toBe(B);
    expect(shown()).not.toContain("Only In A");
    expect(shown()).toContain("Loading jobs list…");
  });
});

describe("jobs page resets (B158)", () => {
  const renderWith = (client: QueryClient) =>
    act(() =>
      root.render(
        <QueryClientProvider client={client}>
          <JobsPage />
        </QueryClientProvider>,
      ),
    );

  it("Given the owner loaded older jobs, picked tech Dani, typed a search and opened a row in business A, when the business in view changes to B, then B's first search has no cursor, no `techIds` and no `q`, the search box is empty and no row is open", async () => {
    api.search = fortyJobs();
    vi.setSystemTime(new Date(TUESDAY));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderWith(client);
    await settle();
    await openFilters();
    await press(inDialog("Dani"));
    await press(inDialog("Show 40 jobs") ?? inDialog("Close"));
    type("Belmont");
    await wait(300);
    await settle();
    await press(button("Show older jobs"));
    await press(rowOf("Job 26"));
    const before = lastSearch();
    expect(before).toMatchObject({ businessId: A, cursor: "c2", techIds: [DANI], q: "Belmont" });
    expect(dialog()).not.toBeNull();

    const askedBefore = api.searched.length;
    auth.businesses = { [B]: ["job.view_all"] };
    renderWith(client);
    await settle();

    const forB = api.searched.slice(askedBefore).filter((body) => body.businessId === B);
    expect(forB.length).toBeGreaterThan(0);
    for (const field of ["cursor", "techIds", "q"]) {
      expect(field in (forB[0] ?? {}), field).toBe(false);
    }
    expect(api.searched.slice(askedBefore).every((body) => body.businessId === B)).toBe(true);
    expect(searchBox()?.value).toBe("");
    expect(dialog()).toBeNull();
    expect(host.querySelector('[aria-current="true"]')).toBeNull();
  });

  it("Given a row is open, when the owner changes a filter, then no row is open", async () => {
    const one = job({ status: "new", jobType: { name: "Rekey", icon: "key" } });
    api.search = () => pageOf([one]);
    await open();
    await press(rowOf("Rekey"));
    expect(dialog()).not.toBeNull();

    await press(view("In progress"));

    expect(lastSearch().statuses).toEqual(["on_the_way", "arrived"]);
    expect(dialog()).toBeNull();
    expect(host.querySelector('[aria-current="true"]')).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-18-2000-web-job-detail (B157, Web job drawer).
describe("jobs page job detail (B157)", () => {
  const heater = () =>
    job({ jobType: { name: "Water heater repair", icon: "wrench" }, techName: "Dani" });
  const detailOf = (parts: Record<string, unknown>) => () => ({
    ok: true,
    value: {
      job: {
        leadSource: "google",
        techName: "Dani",
        customer: {
          id: CUSTOMER,
          name: "John Reed",
          phone: "+13475550190",
          address: "7101 Shore Rd, Bay Ridge 11209",
          notes: "No hot water since last night. Has a dog.",
        },
        timeline: [
          { fromStatus: null, toStatus: "new", byName: "Avi", at: "2026-12-15T20:36:00.000Z" },
          {
            fromStatus: "offered",
            toStatus: "accepted",
            byName: "Dani",
            at: "2026-12-15T20:40:00.000Z",
          },
        ],
        customFieldList: [],
        ...parts,
      },
    },
  });

  it("Given a job row is opened, when the detail loads, then the title is the customer, Details shows phone, address, notes and the lead source, and History shows a line per change with its time in the business zone, newest first", async () => {
    const row = heater();
    api.search = () => pageOf([row]);
    api.detail = detailOf({});
    await open();

    await press(rowOf("Water heater repair"));

    const text = words(dialog() as HTMLElement);
    expect(api.detailAsked).toEqual([{ jobId: row.id, businessId: A }]);
    expect(words(dialog()?.querySelector("h2") as Element)).toBe("John Reed");
    for (const part of [
      "347-555-0190",
      "7101 Shore Rd, Bay Ridge 11209",
      "No hot water since last night. Has a dog.",
      "Google",
      "History",
      "Accepted · Dani",
      "2:40 PM",
      "Created by Avi",
      "2:36 PM",
    ]) {
      expect(text).toContain(part);
    }
    expect(text.indexOf("Accepted · Dani")).toBeLessThan(text.indexOf("Created by Avi"));
  });

  it('Given no customer.view (customer null), when the panel shows, then it reads "No access to customer details"', async () => {
    api.search = () => pageOf([heater()]);
    api.detail = detailOf({ customer: null });
    await open();

    await press(rowOf("Water heater repair"));

    const text = words(dialog() as HTMLElement);
    expect(text).toContain("No access to customer details");
    expect(text).not.toContain("Jordan Lee");
  });

  it('Given the detail is loading or failed, when the drawer shows, then "Loading details…" or "The details didn\'t load" with Try again shows with no footer button, and the row\'s status, time and tech still show', async () => {
    api.search = () => pageOf([heater()]);
    let fail: (answer: unknown) => void = () => undefined;
    api.detail = () =>
      new Promise((resolve) => {
        fail = resolve;
      });
    auth.businesses = { [A]: ["job.view_all", "customer.view", "job.create", "job.cancel"] };
    await open();

    await press(rowOf("Water heater repair"));
    const loading = words(dialog() as HTMLElement);
    const actions = () => dialog()?.querySelectorAll("footer button").length;
    const buttons = [actions()];
    fail({ ok: false, error: { code: "internal" } });
    await settle();
    const failed = words(dialog() as HTMLElement);
    buttons.push(actions());
    const asked = api.detailAsked.length;
    api.detail = detailOf({});
    await press(inDialog("Try again"));

    expect(loading).toContain("Loading details…");
    expect(failed).toContain("The details didn't load");
    expect(buttons).toEqual([0, 0]);
    for (const part of ["Accepted", "Today, 10:00 AM", "Dani"]) {
      expect(loading).toContain(part);
      expect(failed).toContain(part);
    }
    expect(api.detailAsked.length).toBe(asked + 1);
    expect(words(dialog() as HTMLElement)).toContain("John Reed");
    expect(words(dialog() as HTMLElement)).toContain("347-555-0190");
  });

  // Spec: agent-os/specs/2026-12-22-2003-job-drawer-custom-fields (B370). B374: the fields are in
  // Details, not in a Job card. Assumed markup: a part is a <section> with a heading.
  describe("custom fields and call link (B370)", () => {
    const REED = {
      id: CUSTOMER,
      name: "John Reed",
      phone: "+13475550190",
      address: "7101 Shore Rd, Bay Ridge 11209",
      notes: null,
    };
    // Not in ABC order, so a drawer that sorts them fails.
    const carFields = [
      { key: "make", label: "Car make", value: "Toyota" },
      { key: "year", label: "Car year", value: 2008 },
      { key: "all_lost", label: "All keys lost", value: true },
    ];
    const details = () =>
      [...(dialog() as HTMLElement).querySelectorAll("section")].find(
        (one) => words(one.querySelector("h2, h3") ?? one) === "Details",
      );
    const detailWords = () => words(details() ?? document.createElement("p"));
    const showsFields = () => carFields.some((field) => detailWords().includes(field.label));
    const panelLabels = () =>
      carFields
        .filter((field) => words(dialog() as HTMLElement).includes(field.label))
        .map(({ label }) => label);
    const callLinks = () => [
      ...(dialog() as HTMLElement).querySelectorAll<HTMLAnchorElement>('a[href^="tel:"]'),
    ];

    /** Opens the page and the job's drawer from scratch, so a test can compare two jobs. */
    async function openDrawer(parts: Record<string, unknown>) {
      act(() => root.unmount());
      root = createRoot(host);
      api.search = () => pageOf([heater()]);
      api.detail = detailOf(parts);
      await open();
      await press(rowOf("Water heater repair"));
    }

    it("Given a job with custom fields, when the panel shows, then Details shows each label and value, in the API's order", async () => {
      await openDrawer({ customer: REED, customFieldList: carFields });

      const text = detailWords().replace(/ /g, "");

      expect(text).toMatch(/CarmakeToyota.*Caryear2008.*AllkeyslostYes/);
    });

    it("Given a job with no custom fields, when the panel shows, then neither Details nor the rest of the panel has their labels", async () => {
      await openDrawer({ customer: REED, customFieldList: carFields });
      const withFields = showsFields();
      await openDrawer({ customer: REED, customFieldList: [] });
      const withNone = showsFields();

      expect(withFields).toBe(true);
      expect(detailWords()).toContain("7101 Shore Rd");
      expect(withNone).toBe(false);
      expect(panelLabels()).toEqual([]);
    });

    it("Given a customer phone, when the panel shows, then Call and the number are `tel:` links with the E.164 number, and the name is outside the link", async () => {
      await openDrawer({ customer: REED });

      const links = callLinks().map((one) => [one.getAttribute("href"), words(one)]);

      expect(links).toEqual([
        ["tel:+13475550190", "Call"],
        ["tel:+13475550190", "347-555-0190"],
      ]);
      expect(words(dialog()?.querySelector("h2") as Element)).toBe("John Reed");
    });

    // Moved from detail.test.ts (B157). B374: the name is the title, the phone is in Details.
    it("Given a customer with name and phone, when the panel shows, then the title is the name and Details has the phone; with no name, the title is the job type and the phone still shows", async () => {
      const seen = [];
      for (const name of ["John Reed", null]) {
        act(() => root.unmount());
        root = createRoot(host);
        api.search = () => pageOf([{ ...heater(), customerName: name }]);
        api.detail = detailOf({ customer: { ...REED, name } });
        await open();
        await press(rowOf("Water heater repair"));
        seen.push([
          words(dialog()?.querySelector("h2") as Element),
          detailWords().includes("347-555-0190"),
        ]);
      }

      expect(seen).toEqual([
        ["John Reed", true],
        ["Water heater repair", true],
      ]);
    });

    it("Given no customer.view (customer null, empty list), when the panel shows, then there is no custom field and no `tel:` link", async () => {
      await openDrawer({ customer: REED, customFieldList: carFields });
      const allowed = { fields: showsFields(), links: callLinks().length > 0 };
      await openDrawer({ customer: null, customFieldList: [] });
      const refused = { fields: showsFields(), links: callLinks().length > 0 };

      expect(allowed).toEqual({ fields: true, links: true });
      expect(refused).toEqual({ fields: false, links: false });
      expect(words(dialog() as HTMLElement)).toContain("No access to customer details");
    });
  });
});

// Spec: agent-os/specs/2026-12-18-1932-web-job-drawer-extras (B255: banner and Resend, timeline
// offer words, customer Open, Choose a tech). Design: jobs-and-customers-jobs-table-details-open
// (71:1934) and calendar-week-and-assign (Assign tech drawer, Tech busy, Assign error).
// Assumed markup (B374): the banner sits in the panel's body and Resend in its footer; Details has an
// <a> "Open John Reed"; "Who can take it" is a <section> with one "Assign" button per tech, in the
// smallest element that holds the tech's name and no other Assign; the Tech busy check is the shared Dialog (role="alertdialog") with "Pick another tech" and "Assign anyway".
describe("jobs page job drawer extras (B255)", () => {
  const MIKE = "0193b6a0-7c00-7000-8000-0000000000a3";
  const OUTLET = "0193b6a0-7c00-7000-8000-0000000000e2";
  const OWNER = ["job.view_all", "customer.view", "job.assign"];
  const heater = (parts: Partial<JobListItem> = {}) =>
    job({
      status: "offered",
      techId: null,
      techName: null,
      jobType: { name: "Water heater repair", icon: "wrench" },
      ...parts,
    });
  /** Open offers to Dani, Mike and Carlos; the newest sent 4 minutes before noon Tuesday. */
  const threeOffers = [
    { techId: DANI, techName: "Dani", sentAt: "2026-12-15T17:50:00.000Z" },
    { techId: MIKE, techName: "Mike", sentAt: "2026-12-15T17:53:00.000Z" },
    { techId: CARLOS, techName: "Carlos", sentAt: "2026-12-15T17:56:00.000Z" },
  ];
  const detailOf =
    (parts: Record<string, unknown> = {}) =>
    () => ({
      ok: true,
      value: {
        job: {
          status: "offered",
          leadSource: null,
          customer: {
            id: CUSTOMER,
            name: "John Reed",
            phone: "+13475550190",
            address: "7101 Shore Rd, Bay Ridge 11209",
            notes: null,
          },
          timeline: [
            { fromStatus: null, toStatus: "new", byName: "Avi", at: "2026-12-15T17:49:00.000Z" },
            {
              fromStatus: "new",
              toStatus: "offered",
              byName: "Avi",
              at: "2026-12-15T17:50:00.000Z",
            },
          ],
          openOffers: threeOffers,
          customFieldList: [],
          ...parts,
        },
      },
    });
  const freeTechs = () => ({
    ok: true,
    value: {
      jobId: CUSTOMER,
      timeZone: "America/Chicago",
      start: "2026-12-15T22:00:00.000Z",
      minutes: 60,
      techs: [
        {
          id: DANI,
          name: "Dani",
          current: false,
          overlapMinutes: 0,
          freeFrom: null,
          freeUntil: null,
          jobsThatDay: 0,
          clashes: [],
        },
        {
          id: MIKE,
          name: "Mike",
          current: false,
          overlapMinutes: 30,
          freeFrom: null,
          freeUntil: null,
          jobsThatDay: 0,
          clashes: [{ jobId: OUTLET, start: "2026-12-15T22:30:00.000Z", minutes: 60 }],
        },
      ],
    },
  });
  const failed = (code: string) => ({ ok: false, error: { code } });
  const sentTo = (id: string) => api.sent.filter((one) => one.id === id);
  const drawerText = () => words(dialog() as HTMLElement);
  const whoCanTakeIt = () =>
    [...(dialog() as HTMLElement).querySelectorAll("section")].find(
      (one) => words(one.querySelector("h2, h3") ?? one) === "Who can take it",
    );
  const assignIn = (scope: ParentNode) =>
    buttonsIn(scope).filter((one) => /^Assign( |$)/.test(words(one)));
  /** Each tech's words with their own Assign button, from the top. */
  const techs = () => {
    const part = whoCanTakeIt();
    return (part ? assignIn(part) : []).map((assign) => {
      let row: HTMLElement = assign;
      while (
        row.parentElement &&
        row.parentElement !== part &&
        assignIn(row.parentElement).length === 1
      ) {
        row = row.parentElement;
      }
      return { assign, text: words(row) };
    });
  };
  const assignTo = (name: string) => techs().find((one) => one.text.includes(name))?.assign;
  const busyCheck = () => document.querySelector<HTMLElement>('[role="alertdialog"]');

  async function openHeater(row = heater(), detail = detailOf()) {
    api.search = () => pageOf([row]);
    api.detail = detail;
    await open();
    await press(rowOf("Water heater repair"));
    return row;
  }

  describe("banner and Resend", () => {
    beforeEach(() => {
      auth.businesses = { [A]: OWNER };
      api.answers.getFreeTechs = freeTechs;
      api.answers.sendOffers = () => ({ ok: true, value: { job: {}, offers: [] } });
    });

    it('Given an offered job with 3 open offers, the newest sent 4 minutes ago, when the drawer shows, then the banner reads "No tech has accepted yet" and "Offered to 3 techs 4 min ago."', async () => {
      await openHeater();

      const text = drawerText();

      expect(text).toContain("No tech has accepted yet");
      expect(text).toContain("Offered to 3 techs 4 min ago.");
    });

    it("Given a job that is not offered, when the drawer shows, then no banner shows", async () => {
      await openHeater(
        heater({ status: "accepted", techId: DANI, techName: "Dani" }),
        detailOf({ status: "accepted", openOffers: [] }),
      );

      const text = drawerText();

      expect(text).toContain("John Reed");
      expect(text).not.toContain("No tech has accepted yet");
      expect(inDialog("Resend")).toBeUndefined();
    });

    it("Given an owner without job.assign, when the banner shows, then Resend does not show", async () => {
      auth.businesses = { [A]: ["job.view_all", "customer.view"] };

      await openHeater();

      expect(drawerText()).toContain("No tech has accepted yet");
      expect(inDialog("Resend")).toBeUndefined();
    });

    // B297 (Edan, issue 397): Resend opens the Resend to list first; these send to Dani from it.
    async function resendToDani() {
      await press(inDialog("Resend"));
      const dani = [...(dialog()?.querySelectorAll("label") ?? [])].find((one) =>
        words(one).startsWith("Dani"),
      );
      await press(dani?.querySelector("input") ?? null);
      await press(inDialog("Resend to 1"));
    }

    it("Given Dani is picked from Resend, when the API answers 201, then sendOffers was sent with businessId and `techIds` [Dani] and the detail and jobs list read again", async () => {
      const row = await openHeater();
      const details = api.detailAsked.length;
      const searches = api.searched.length;

      await resendToDani();

      expect(sentTo("sendOffers")).toEqual([
        {
          id: "sendOffers",
          params: { jobId: row.id },
          query: undefined,
          body: { businessId: A, techIds: [DANI] },
        },
      ]);
      expect(api.detailAsked.length).toBeGreaterThan(details);
      expect(api.searched.length).toBeGreaterThan(searches);
    });

    it('Given Dani is picked from Resend, when the API answers 409 no_techs, then the job shows again and the banner says "No one else can take it right now"', async () => {
      api.answers.sendOffers = () => failed("no_techs");
      await openHeater();

      await resendToDani();

      expect(drawerText()).toContain("No one else can take it right now");
      expect(drawerText()).toContain("History");
    });

    it('Given Dani is picked from Resend, when the API answers 409 job_not_open, then the banner says "This job was already taken" and the detail reads again', async () => {
      api.answers.sendOffers = () => failed("job_not_open");
      await openHeater();
      const details = api.detailAsked.length;

      await resendToDani();

      expect(drawerText()).toContain("This job was already taken");
      expect(api.detailAsked.length).toBeGreaterThan(details);
    });

    it('Given Dani is picked from Resend, when no answer comes, then "Couldn\'t resend" shows with Try again, and Try again sends the same call', async () => {
      api.answers.sendOffers = () => failed("service_unavailable");
      await openHeater();

      await resendToDani();
      const text = drawerText();
      await press(inDialog("Try again"));

      expect(text).toContain("Couldn't resend");
      expect(sentTo("sendOffers")).toHaveLength(2);
      expect(sentTo("sendOffers")[1]).toEqual(sentTo("sendOffers")[0]);
    });

    it("Given Dani is picked from Resend and the send is in flight, when the drawer shows, then Resend to 1 is off", async () => {
      api.answers.sendOffers = () => new Promise(() => undefined);
      await openHeater();

      await resendToDani();

      expect(inDialog("Sending")?.getAttribute("aria-disabled")).toBe("true");
    });
  });

  describe("timeline offer words", () => {
    it('Given an offered job with open offers to Dani, Mike and Carlos, when History shows, then a first grey line reads "Waiting for accept" with "—" and the newest offered line under it "Offered to Dani, Mike, Carlos"', async () => {
      await openHeater();

      const history = [...(dialog() as HTMLElement).querySelectorAll("section")].find(
        (one) => words(one.querySelector("h2, h3") ?? one) === "History",
      );
      const lines = [...(history?.querySelectorAll("li") ?? [])].map(words);

      expect(lines[0]).toBe("Waiting for accept —");
      expect(lines[1]).toContain("Offered to Dani, Mike, Carlos");
    });
  });

  describe("customer Open", () => {
    const openLink = () =>
      [...(dialog() as HTMLElement).querySelectorAll("a")].find((one) =>
        words(one).startsWith("Open"),
      );

    it("Given the detail has a customer, when Details shows, then an Open John Reed link goes to /customers?customer=<id>", async () => {
      await openHeater();

      const link = openLink();

      expect(link?.getAttribute("href")).toBe(`/customers?customer=${CUSTOMER}`);
      expect(words(link as Element)).toBe("Open John Reed");
    });

    it("Given no customer.view (customer null), when the panel shows, then no Open link shows", async () => {
      await openHeater(heater(), detailOf({ customer: null }));

      const link = openLink();

      expect(drawerText()).toContain("No access to customer details");
      expect(link).toBeUndefined();
    });
  });

  // B374: Choose a tech (pick, assign, Back) became Who can take it, with Assign on each tech.
  describe("Who can take it", () => {
    beforeEach(() => {
      auth.businesses = { [A]: OWNER };
      api.answers.getFreeTechs = freeTechs;
      api.answers.assignJob = () => ({ ok: true, value: { job: {}, techNotified: true } });
    });

    it("Given a new or offered job and job.assign, when the panel shows, then it has Who can take it; an accepted, done or canceled job, or no job.assign, has none", async () => {
      const shownFor = async (status: JobListItem["status"], permissions = OWNER) => {
        auth.businesses = { [A]: permissions };
        api.search = () => pageOf([heater({ status })]);
        api.detail = detailOf({ status, openOffers: [] });
        await open();
        await press(rowOf("Water heater repair"));
        const there = whoCanTakeIt() !== undefined;
        act(() => root.unmount());
        root = createRoot(host);
        return there;
      };

      const seen = [];
      for (const status of ["new", "offered", "accepted", "done", "canceled"] as const) {
        seen.push(await shownFor(status));
      }
      const withoutAssign = await shownFor("offered", ["job.view_all", "customer.view"]);

      expect(seen).toEqual([true, true, false, false, false]);
      expect(withoutAssign).toBe(false);
    });

    it("Given the panel opens, when the techs load, then each tech shows name, free or until when they are busy, and Assign, free first", async () => {
      const row = await openHeater();

      const [first, second] = techs();

      expect(sentTo("getFreeTechs")[0]).toMatchObject({
        params: { jobId: row.id },
        query: { businessId: A },
      });
      expect(techs()).toHaveLength(2);
      expect(first?.text).toMatch(/Dani.*Free/);
      expect(second?.text).toMatch(/Mike.*Busy until 5:30 PM/);
      expect([first?.assign.disabled, second?.assign.disabled]).toEqual([false, false]);
    });

    it("Given Assign on Dani is pressed, then assignJob is sent with Dani's id and no allowOverlap", async () => {
      const row = await openHeater();

      await press(assignTo("Dani"));

      expect(sentTo("assignJob")).toEqual([
        {
          id: "assignJob",
          params: { jobId: row.id },
          query: undefined,
          body: { businessId: A, techId: DANI },
        },
      ]);
    });

    it("Given the assign answers 200, when it is done, then the panel still shows the job, and the jobs list and detail read again", async () => {
      await openHeater();
      const details = api.detailAsked.length;
      const searches = api.searched.length;

      await press(assignTo("Dani"));

      expect(drawerText()).toContain("History");
      expect(api.detailAsked.length).toBeGreaterThan(details);
      expect(api.searched.length).toBeGreaterThan(searches);
    });

    it('Given the assign answers 409 tech_busy, when the dialog shows, then it offers "Assign anyway" and "Pick another tech" last, as its main button (B549, before: first), and Assign anyway sends allowOverlap: true', async () => {
      api.answers.assignJob = (input) =>
        (input.body as { allowOverlap?: boolean }).allowOverlap
          ? { ok: true, value: { job: {}, techNotified: true } }
          : failed("tech_busy");
      await openHeater();

      await press(assignTo("Mike"));
      const check = busyCheck();
      const labels = check ? buttonsIn(check).map(words) : [];
      await press(check ? named(check, "Assign anyway") : undefined);

      expect(labels).toEqual(["Assign anyway", "Pick another tech"]);
      expect(sentTo("assignJob").map((one) => one.body)).toEqual([
        { businessId: A, techId: MIKE },
        { businessId: A, techId: MIKE, allowOverlap: true },
      ]);
    });

    it("Given the assign answers 409 job_not_open, when the panel shows, then the Assign error banner gives the calendar's reason and the tech list reads again", async () => {
      api.answers.assignJob = () => failed("job_not_open");
      await openHeater();
      const lists = sentTo("getFreeTechs").length;

      await press(assignTo("Dani"));

      expect(drawerText()).toContain("Couldn't assign the job");
      expect(drawerText()).toContain(
        "The job just changed. Check the calendar and pick a tech again.",
      );
      expect(sentTo("getFreeTechs").length).toBeGreaterThan(lists);
    });

    it("Given the techs show, when the panel is closed, then nothing was sent", async () => {
      await openHeater();
      const listed = techs().length;

      await press(inDialog("Close"));

      expect(listed).toBe(2);
      expect(dialog()).toBeNull();
      expect(sentTo("assignJob")).toEqual([]);
      expect(sentTo("sendOffers")).toEqual([]);
    });
  });
});

// Spec: agent-os/specs/2026-12-18-2041-web-cancel-reason (B227). Design jobs-cancel-job-reason.
// Assumed markup: the drawer footer has a "Cancel job" button; it opens the shared Dialog (role
// "alertdialog" or "dialog") titled "Cancel this job?" with four radios (input type="radio" in a
// label, or role="radio"), an Other text field (label or placeholder "Type a short reason",
// maxlength 300), the line under the title, and buttons "Keep job" then "Cancel job"; failures
// show in the dialog, Try again is a button there. The auth door's useUserId() gives the
// signed-in person's id.
describe("jobs page cancel reason (B227)", () => {
  const ME = "0193b6a0-7c00-7000-8000-0000000000a9";
  const OWNER = ["job.view_all", "customer.view", "job.cancel"];
  const TAKEN_LINE =
    "Dani is on this job and gets a notice with the reason. No money moves. The customer gets no message.";
  const PLAIN_LINE = "No money moves. The customer gets no message.";
  const rekey = (parts: Partial<JobListItem> = {}) =>
    job({
      status: "accepted",
      techId: DANI,
      techName: "Dani",
      jobType: { name: "Rekey front door", icon: "key" },
      ...parts,
    });
  const detailOf = (status: string, techId: string | null, techName: string | null) => () => ({
    ok: true,
    value: {
      job: {
        status,
        techId,
        techName,
        leadSource: null,
        customer: {
          id: CUSTOMER,
          name: "John Reed",
          phone: "+13475550190",
          address: "7101 Shore Rd, Bay Ridge 11209",
          notes: null,
        },
        timeline: [
          { fromStatus: null, toStatus: "new", byName: "Avi", at: "2026-12-15T17:49:00.000Z" },
        ],
        openOffers: [],
        customFieldList: [],
      },
    },
  });
  const failed = (code: string) => ({ ok: false, error: { code } });
  const canceled = (techNotified: boolean) => () => ({
    ok: true,
    value: { job: {}, techNotified },
  });
  const sentTo = (id: string) => api.sent.filter((one) => one.id === id);
  const drawer = () => document.querySelector<HTMLElement>('[role="dialog"]');
  const drawerText = () => words(drawer() as HTMLElement);
  const cancelDialog = () =>
    [...document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]')]
      .filter((one) => words(one).includes("Cancel this job?"))
      .at(-1);
  const inCancel = (name: string) => {
    const panel = cancelDialog();
    return panel ? named(panel, name) : undefined;
  };
  const radios = () =>
    [
      ...(cancelDialog()?.querySelectorAll<HTMLElement>(
        'input[type="radio"]:not([aria-hidden]), [role="radio"]',
      ) ?? []),
    ].map((one) => ({
      element: one,
      name: words(one.closest("label") ?? one) || (one.getAttribute("aria-label") ?? ""),
      picked:
        (one as HTMLInputElement).checked === true || one.getAttribute("aria-checked") === "true",
    }));
  const radio = (name: string) => radios().find((one) => one.name === name)?.element;
  const otherField = () =>
    [
      ...(cancelDialog()?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        "input:not([type='radio']), textarea",
      ) ?? []),
    ].find(
      (one) =>
        one.placeholder === "Type a short reason" ||
        words(one.closest("label") ?? one).includes("Type a short reason"),
    );

  function typeOther(text: string) {
    const field = otherField();
    if (!field) throw new Error("no Other field");
    const proto =
      field instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const setValue = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    act(() => {
      setValue?.call(field, text);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  async function openRekey(row = rekey(), detail = detailOf(row.status, row.techId, row.techName)) {
    api.search = () => pageOf([row]);
    api.detail = detail;
    await open();
    await press(rowOf("Rekey front door"));
    return row;
  }

  async function openCancel(row = rekey()) {
    const opened = await openRekey(row);
    await press(drawer() ? named(drawer() as HTMLElement, "Cancel job") : undefined);
    return opened;
  }

  beforeEach(() => {
    auth.businesses = { [A]: OWNER };
    auth.userId = ME;
    api.answers.cancelJob = canceled(true);
  });

  describe("button", () => {
    const shownFor = async (status: JobListItem["status"], permissions = OWNER) => {
      auth.businesses = { [A]: permissions };
      await openRekey(rekey({ status }));
      if (!words(drawer() as HTMLElement).includes("Rekey front door"))
        throw new Error("no drawer");
      const there = named(drawer() as HTMLElement, "Cancel job") !== undefined;
      act(() => root.unmount());
      root = createRoot(host);
      return there;
    };

    it("Given a new, offered, accepted, on the way or arrived job and job.cancel, when the drawer shows, then its footer has Cancel job", async () => {
      const seen = [];

      for (const status of ["new", "offered", "accepted", "on_the_way", "arrived"] as const) {
        seen.push(await shownFor(status));
      }

      expect(seen).toEqual([true, true, true, true, true]);
    });

    it("Given a done or canceled job, when the drawer shows, then its footer has no Cancel job", async () => {
      const seen = [];

      for (const status of ["done", "canceled"] as const) {
        seen.push(await shownFor(status));
      }

      expect(seen).toEqual([false, false]);
    });

    it("Given no job.cancel in that business, when the drawer shows, then its footer has no Cancel job", async () => {
      const there = await shownFor("accepted", ["job.view_all", "customer.view"]);

      expect(there).toBe(false);
    });

    it("Given a new or offered job with job.assign and job.cancel, when the drawer shows, then the footer has Cancel job then the send button (B374, before: Choose a tech)", async () => {
      auth.businesses = { [A]: [...OWNER, "job.assign"] };
      const dani = { id: DANI, name: "Dani", current: false, overlapMinutes: 0, jobsThatDay: 0 };
      api.answers.getFreeTechs = () => ({
        ok: true,
        value: {
          jobId: CUSTOMER,
          timeZone: "America/Chicago",
          start: "2026-12-15T16:00:00.000Z",
          minutes: 60,
          techs: [{ ...dani, freeFrom: null, freeUntil: null, clashes: [] }],
        },
      });
      await openRekey(rekey({ status: "new", techId: null, techName: null }));

      const cancel = named(drawer() as HTMLElement, "Cancel job");
      const send = named(drawer() as HTMLElement, "Send to 1 free tech");

      expect(cancel).toBeDefined();
      expect(send).toBeDefined();
      expect(
        (cancel as HTMLElement).compareDocumentPosition(send as HTMLElement) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
  });

  describe("dialog", () => {
    it('Given Cancel job is pressed, when the dialog opens, then it reads "Cancel this job?", Customer canceled is picked and the Other text is empty', async () => {
      await openCancel();

      const picked = radios()
        .filter((one) => one.picked)
        .map((one) => one.name);

      expect(cancelDialog()).toBeDefined();
      expect(picked).toEqual(["Customer canceled"]);
      expect(otherField()?.value ?? "").toBe("");
    });

    it("Given the dialog, when it shows, then the choices are Customer canceled, Customer found someone else, Made by mistake and Other, and the buttons are Keep job then Cancel job", async () => {
      await openCancel();

      const names = radios().map((one) => one.name);
      const labels = buttonsIn(cancelDialog() as HTMLElement)
        .map(words)
        .filter((one) => one === "Keep job" || one === "Cancel job");

      expect(names).toEqual([
        "Customer canceled",
        "Customer found someone else",
        "Made by mistake",
        "Other",
      ]);
      expect(labels).toEqual(["Keep job", "Cancel job"]);
    });

    it('Given a job taken by Dani (accepted, on the way or arrived) and a signed-in owner who is not Dani, when the dialog opens, then it reads "Dani is on this job and gets a notice with the reason. No money moves. The customer gets no message."', async () => {
      await openCancel(rekey({ status: "on_the_way" }));

      const text = words(cancelDialog() as HTMLElement);

      expect(text).toContain(TAKEN_LINE);
    });

    it("Given the row still says Dani but the detail says Mike holds the job, when the dialog opens, then it names Mike, the tech the detail reads", async () => {
      const MIKE_ID = "0193b6a0-7c00-7000-8000-0000000000b3";
      const row = rekey({ status: "on_the_way" });
      await openRekey(row, detailOf("on_the_way", MIKE_ID, "Mike"));
      await press(drawer() ? named(drawer() as HTMLElement, "Cancel job") : undefined);

      const text = words(cancelDialog() as HTMLElement);

      expect(text).toContain("Mike is on this job");
      expect(text).not.toContain("Dani is on this job");
    });

    it('Given a new or offered job, or a job held by the signed-in owner, when the dialog opens, then it reads "No money moves. The customer gets no message." and names no tech', async () => {
      await openCancel(rekey({ techId: ME, techName: "Avi" }));

      const text = words(cancelDialog() as HTMLElement);

      expect(text).toContain(PLAIN_LINE);
      expect(text).not.toContain("is on this job");
      expect(text).not.toContain("Avi");
    });

    it('Given Other is picked, when the dialog shows, then a text field "Type a short reason" shows and takes at most 300 characters', async () => {
      await openCancel();

      await press(radio("Other"));
      const field = otherField();

      expect(field).toBeDefined();
      expect(field?.maxLength).toBe(300);
    });

    it("Given Other is picked and its text is empty or only spaces, when the dialog shows, then Cancel job is off", async () => {
      await openCancel();
      await press(radio("Other"));

      const empty = inCancel("Cancel job")?.disabled;
      typeOther("   ");
      await settle();
      const spaces = inCancel("Cancel job")?.disabled;
      typeOther("Door was open");
      await settle();
      const typed = inCancel("Cancel job")?.disabled;

      expect([empty, spaces, typed]).toEqual([true, true, false]);
    });
  });

  describe("reason sent", () => {
    it("Given Customer canceled, Customer found someone else or Made by mistake is picked, when the call is built, then the reason is that choice's words", async () => {
      await openCancel();

      await press(radio("Made by mistake"));
      await press(inCancel("Cancel job"));

      expect(sentTo("cancelJob").map((one) => (one.body as { reason: string }).reason)).toEqual([
        "Made by mistake",
      ]);
    });

    it("Given Other with text that has spaces around it, when the call is built, then the reason is the trimmed text", async () => {
      await openCancel();
      await press(radio("Other"));

      typeOther("  Door was already open  ");
      await settle();
      await press(inCancel("Cancel job"));

      expect(sentTo("cancelJob").map((one) => (one.body as { reason: string }).reason)).toEqual([
        "Door was already open",
      ]);
    });

    it("Given business A's jobs page, when the owner cancels a job, then cancelJob is sent with A's businessId, the job's id and the reason, and nothing else", async () => {
      const row = await openCancel();

      await press(inCancel("Cancel job"));

      expect(sentTo("cancelJob")).toEqual([
        {
          id: "cancelJob",
          params: { jobId: row.id },
          query: undefined,
          body: { businessId: A, reason: "Customer canceled" },
        },
      ]);
    });
  });

  describe("answers", () => {
    it('Given the API answers 200 with techNotified true, when the cancel ends, then the dialog closes, the jobs list and detail read again and the drawer banner says "Job canceled. Dani was told."', async () => {
      await openCancel();
      const details = api.detailAsked.length;
      const searches = api.searched.length;

      await press(inCancel("Cancel job"));

      expect(cancelDialog()).toBeUndefined();
      expect(api.detailAsked.length).toBeGreaterThan(details);
      expect(api.searched.length).toBeGreaterThan(searches);
      expect(drawerText()).toContain("Job canceled. Dani was told.");
    });

    it('Given the API answers 200 with techNotified false, when the cancel ends, then the dialog closes, the jobs read again and the banner says "Job canceled."', async () => {
      api.answers.cancelJob = canceled(false);
      await openCancel();
      const searches = api.searched.length;

      await press(inCancel("Cancel job"));

      expect(cancelDialog()).toBeUndefined();
      expect(api.searched.length).toBeGreaterThan(searches);
      expect(drawerText()).toContain("Job canceled.");
      expect(drawerText()).not.toContain("was told");
    });

    it('Given 409 illegal_status_change, when the cancel ends, then the dialog says "This job is already done, so it can\'t be canceled." and the jobs read again', async () => {
      api.answers.cancelJob = () => failed("illegal_status_change");
      await openCancel();
      const searches = api.searched.length;

      await press(inCancel("Cancel job"));

      expect(words(cancelDialog() as HTMLElement)).toContain(
        "This job is already done, so it can't be canceled.",
      );
      expect(api.searched.length).toBeGreaterThan(searches);
    });

    it('Given 404 not_found, when the cancel ends, then the dialog closes, the jobs read again and the drawer says "This job is no longer available."', async () => {
      api.answers.cancelJob = () => failed("not_found");
      await openCancel();
      const searches = api.searched.length;

      await press(inCancel("Cancel job"));

      expect(cancelDialog()).toBeUndefined();
      expect(api.searched.length).toBeGreaterThan(searches);
      expect(drawerText()).toContain("This job is no longer available.");
    });

    it('Given no answer, when the cancel ends, then the dialog says "We can\'t tell if it was canceled" with Try again, and Try again sends the same call', async () => {
      api.answers.cancelJob = () => failed("service_unavailable");
      await openCancel();

      await press(inCancel("Cancel job"));
      const text = words(cancelDialog() as HTMLElement);
      await press(inCancel("Try again"));

      expect(text).toContain("We can't tell if it was canceled.");
      expect(sentTo("cancelJob")).toHaveLength(2);
      expect(sentTo("cancelJob")[1]).toEqual(sentTo("cancelJob")[0]);
    });

    it("Given a cancel being sent, when Cancel job is pressed again, then no second call is sent and the button is off", async () => {
      api.answers.cancelJob = () => new Promise(() => undefined);
      await openCancel();
      const send = inCancel("Cancel job");

      act(() => {
        send?.click();
        send?.click();
      });
      await settle();

      expect(sentTo("cancelJob")).toHaveLength(1);
      expect(inCancel("Cancel job")?.disabled).toBe(true);
    });

    it("Given the dialog, when Keep job or Escape is pressed, then it closes and nothing is sent", async () => {
      await openCancel();

      await press(inCancel("Keep job"));
      const afterKeep = cancelDialog();
      await press(named(drawer() as HTMLElement, "Cancel job"));
      key(cancelDialog() as HTMLElement, "Escape");
      await settle();

      expect(afterKeep).toBeUndefined();
      expect(cancelDialog()).toBeUndefined();
      expect(sentTo("cancelJob")).toEqual([]);
    });
  });

  describe("permissions", () => {
    it('Given the API refuses (403 permission_denied), when the cancel ends, then the dialog says "You can\'t cancel jobs in this business." and the jobs read again', async () => {
      api.answers.cancelJob = () => failed("permission_denied");
      await openCancel();
      const searches = api.searched.length;

      await press(inCancel("Cancel job"));

      expect(words(cancelDialog() as HTMLElement)).toContain(
        "You can't cancel jobs in this business.",
      );
      expect(api.searched.length).toBeGreaterThan(searches);
    });

    it("Given the web, when Cancel job is shown or hidden, then it follows job.cancel for display only; the API checks job.cancel and job.view_all on every call", async () => {
      auth.businesses = { [A]: ["job.view_all", "job.cancel"] };
      await openCancel();

      await press(inCancel("Cancel job"));

      expect(sentTo("cancelJob")).toHaveLength(1);
    });

    it("Given a cancel's reason, when it is sent or fails, then it is not logged and the dialog opens empty again next time", async () => {
      const logged = (["log", "info", "warn", "error", "debug"] as const).map((name) =>
        vi.spyOn(console, name).mockImplementation(() => undefined),
      );
      api.answers.cancelJob = () => failed("internal_error");
      await openCancel();
      await press(radio("Other"));
      typeOther("Gate code is 4471");
      await settle();

      await press(inCancel("Cancel job"));
      await press(inCancel("Keep job"));
      await press(named(drawer() as HTMLElement, "Cancel job"));
      const picked = radios()
        .filter((one) => one.picked)
        .map((one) => one.name);
      const calls = logged.flatMap((spy) => spy.mock.calls.map((args) => JSON.stringify(args)));
      for (const spy of logged) spy.mockRestore();

      expect(sentTo("cancelJob")).toHaveLength(1);
      expect(calls.some((one) => one.includes("Gate code is 4471"))).toBe(false);
      expect(picked).toEqual(["Customer canceled"]);
      expect(otherField()?.value ?? "").toBe("");
    });
  });
});

// B266 (spec agent-os/specs/2026-12-18-2201-month-drilldown): This month links open /jobs with the
// drill in the URL search. The page sits on a small test router at `/jobs`; it reads the search
// itself (the test route has no validateSearch). Chicago, so November runs from
// 2026-11-01T05:00:00.000Z to 2026-12-01T06:00:00.000Z.
describe("jobs page drill (B266)", () => {
  const NOVEMBER = { doneFrom: "2026-11-01T05:00:00.000Z", doneTo: "2026-12-01T06:00:00.000Z" };
  let router: ReturnType<typeof makeRouter>;

  function makeRouter(url: string) {
    const top = createRootRoute({ component: Outlet });
    const jobs = createRoute({ getParentRoute: () => top, path: "/jobs", component: JobsPage });
    return createRouter({
      routeTree: top.addChildren([jobs]),
      history: createMemoryHistory({ initialEntries: [url] }),
    });
  }

  async function openAt(url: string) {
    vi.setSystemTime(new Date(TUESDAY));
    router = makeRouter(url);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      );
    });
    await settle();
  }

  it("[J6] Given /jobs?month=2026-11&payment=cash, when the jobs page opens, then the chip shows and the list asks with the drill", async () => {
    await openAt("/jobs?month=2026-11&payment=cash");

    const asked = lastSearch();
    expect(shown()).toContain("Cash · November 2026");
    expect(asked.paymentMethods).toEqual(["cash"]);
    expect(asked).toMatchObject(NOVEMBER);
    expect("from" in asked || "to" in asked).toBe(false);
    // No search ever went out without the drill, so no unfiltered list flashes first.
    expect(api.searched.every((body) => "doneFrom" in body)).toBe(true);
  });

  it("[J6] Given /jobs?month=2026-11&weekday=6, when the jobs page opens, then the list asks for weekday 6", async () => {
    await openAt("/jobs?month=2026-11&weekday=6");

    expect(shown()).toContain("Saturday · November 2026");
    expect(lastSearch().weekdays).toEqual([6]);
  });

  it("[J7] Given the chip, when × is pressed, then the page goes to /jobs and asks without the drill", async () => {
    await openAt("/jobs?month=2026-11&payment=cash");

    await press(button("Remove Cash · November 2026"));

    expect(router.state.location.pathname).toBe("/jobs");
    expect(router.state.location.search).toEqual({});
    expect(shown()).not.toContain("November 2026");
    expect("doneFrom" in lastSearch()).toBe(false);
    expect("paymentMethods" in lastSearch()).toBe(false);
  });

  it("[J7] Given the chip and no jobs, when Clear filters is pressed, then the page goes to /jobs and asks without the drill", async () => {
    api.search = (body) => (body.doneFrom ? pageOf([]) : pageOf([job()]));
    await openAt("/jobs?month=2026-11&source=google");

    await press(button("Clear filters"));

    expect(router.state.location.search).toEqual({});
    expect(shown()).not.toContain("November 2026");
    expect("doneFrom" in lastSearch()).toBe(false);
    expect("leadSources" in lastSearch()).toBe(false);
  });

  it("[J8] Given /jobs with a bad drill search, when the page opens, then it shows the plain list", async () => {
    await openAt("/jobs?month=2026-13&payment=cash");

    expect(shown()).not.toContain("Cash ·");
    expect(api.searched.length).toBeGreaterThan(0);
    expect(api.searched.every((body) => !("doneFrom" in body) && !("paymentMethods" in body))).toBe(
      true,
    );
  });
});

// Spec: agent-os/specs/2026-12-20-2033-resend-pick-techs (B297, acceptance "Web Resend to" and
// "Permissions"). Design jobs-resend-pick-techs (223:12143). Noon Tuesday in America/Chicago.
// Assumed markup: Resend (in the panel's footer, B374) opens the list inside the job drawer (role="dialog"); each
// row is a <label> holding an <input type="checkbox">, then the tech's name, then the detail;
// a row that cannot be picked has its checkbox `disabled`; the footer has buttons "Cancel" and
// the main button whose words are the resend count; failures show in the drawer with a
// "Try again" button.
describe("jobs page Resend to (B297)", () => {
  const ME = "0193b6a0-7c00-7000-8000-0000000000a0";
  const MIKE = "0193b6a0-7c00-7000-8000-0000000000a3";
  const SARA = "0193b6a0-7c00-7000-8000-0000000000a5";
  const OTHER_JOB = "0193b6a0-7c00-7000-8000-0000000000e3";
  const OWNER = ["job.view_all", "customer.view", "job.assign"];
  const heater = () =>
    job({
      status: "offered",
      techId: null,
      techName: null,
      jobType: { name: "Water heater repair", icon: "wrench" },
    });
  /** Dani's offer sent 12 minutes before noon, Mike's 10. */
  const detail = () => ({
    ok: true,
    value: {
      job: {
        status: "offered",
        leadSource: null,
        customer: null,
        timeline: [
          { fromStatus: null, toStatus: "new", byName: "Avi", at: "2026-12-15T17:47:00.000Z" },
          { fromStatus: "new", toStatus: "offered", byName: "Avi", at: "2026-12-15T17:48:00.000Z" },
        ],
        openOffers: [
          { techId: DANI, techName: "Dani", sentAt: "2026-12-15T17:48:00.000Z" },
          { techId: MIKE, techName: "Mike", sentAt: "2026-12-15T17:50:00.000Z" },
        ],
        customFieldList: [],
      },
    },
  });
  const free = (id: string, name: string, parts: Record<string, unknown> = {}) => ({
    id,
    name,
    current: false,
    overlapMinutes: 0,
    freeFrom: null,
    freeUntil: null,
    jobsThatDay: 0,
    clashes: [],
    ...parts,
  });
  /** getFreeTechs order: Carlos, the caller, Sara (busy 4:00 to 5:30 PM), Mike, Dani. */
  const freeTechs = () => ({
    ok: true,
    value: {
      jobId: CUSTOMER,
      timeZone: "America/Chicago",
      start: "2026-12-15T22:30:00.000Z",
      minutes: 60,
      techs: [
        free(CARLOS, "Carlos"),
        free(ME, "Avi"),
        free(SARA, "Sara", {
          overlapMinutes: 60,
          clashes: [{ jobId: OTHER_JOB, start: "2026-12-15T22:00:00.000Z", minutes: 90 }],
        }),
        free(MIKE, "Mike"),
        free(DANI, "Dani"),
      ],
      job: { number: 1043, customerName: null, quotedPriceCents: null, offeredTo: 2 },
    },
  });
  const failed = (code: string, details?: { path: string; message: string }[]) => ({
    ok: false,
    error: { code, message: code, ...(details ? { details } : {}) },
  });
  const sentTo = (id: string) => api.sent.filter((one) => one.id === id);
  const drawerText = () => words(dialog() as HTMLElement);
  const techRows = () =>
    [...(dialog()?.querySelectorAll("label") ?? [])].filter((one) =>
      one.querySelector('input[type="checkbox"]'),
    );
  const rowFor = (name: string) => techRows().find((one) => words(one).startsWith(name));
  const boxOf = (name: string) =>
    rowFor(name)?.querySelector<HTMLInputElement>('input[type="checkbox"]') ?? null;
  const mainButton = () =>
    buttonsIn(dialog() as HTMLElement).find((one) => /^Resend to \d+$/.test(words(one)));

  async function openResendTo(read: () => unknown = detail) {
    // One row for every search, so the open job keeps its id when the list reads again.
    const row = heater();
    api.search = () => pageOf([row]);
    api.detail = read;
    await open();
    await press(rowOf("Water heater repair"));
    await press(inDialog("Resend"));
  }

  async function pick(...names: string[]) {
    for (const name of names) await press(boxOf(name));
  }

  beforeEach(() => {
    auth.businesses = { [A]: OWNER };
    auth.userId = ME;
    api.answers.getFreeTechs = freeTechs;
    api.answers.sendOffers = () => ({ ok: true, value: { job: {}, offers: [] } });
  });

  it('Given an offered job and `job.assign`, when Resend is pressed, then no call is sent and the drawer shows "Resend to" with "Picked techs get the offer push again"', async () => {
    api.search = () => pageOf([heater()]);
    api.detail = detail;
    await open();
    await press(rowOf("Water heater repair"));

    await press(inDialog("Resend"));

    expect(sentTo("sendOffers")).toEqual([]);
    expect(drawerText()).toContain("Resend to");
    expect(drawerText()).toContain("Picked techs get the offer push again");
  });

  it("Given open offers to Dani and Mike and free techs Carlos and Sara, when the list shows, then Dani and Mike come first in `openOffers` order, then the rest in free-techs order, and the caller is not listed", async () => {
    await openResendTo();

    const names = techRows().map((one) => words(one).split(" ")[0]);

    expect(names).toEqual(["Dani", "Mike", "Carlos", "Sara"]);
  });

  it('Given Dani\'s open offer was sent 12 minutes ago, when her row shows, then it reads "Has the offer · sent 12 min ago"', async () => {
    await openResendTo();

    const row = rowFor("Dani");

    expect(words(row as HTMLElement)).toContain("Has the offer · sent 12 min ago");
  });

  it('Given Carlos has no offer and no clash, when his row shows, then it reads "Free then · gets a new offer"', async () => {
    await openResendTo();

    const row = rowFor("Carlos");

    expect(words(row as HTMLElement)).toContain("Free then · gets a new offer");
  });

  it('Given Sara has a job 4:00 to 5:30 PM that meets this job, when her row shows, then it reads "Busy then · 4:00–5:30 PM" and she can be picked', async () => {
    await openResendTo();

    await pick("Sara");

    expect(words(rowFor("Sara") as HTMLElement)).toContain("Busy then · 4:00–5:30 PM");
    expect(boxOf("Sara")?.disabled).toBe(false);
    expect(boxOf("Sara")?.checked).toBe(true);
  });

  it('Given Carlos declined this job\'s offer (`declinedTechIds`), when his row shows, then it reads "Declined", its checkbox is off, and it comes after every row that can be picked', async () => {
    const declined = () => {
      const answer = detail();
      return { ...answer, value: { job: { ...answer.value.job, declinedTechIds: [CARLOS] } } };
    };
    await openResendTo(declined);

    const names = techRows().map((one) => words(one).split(" ")[0]);

    expect(names).toEqual(["Dani", "Mike", "Sara", "Carlos"]);
    expect(words(rowFor("Carlos") as HTMLElement)).toContain("Declined");
    expect(boxOf("Carlos")?.disabled).toBe(true);
  });

  it('Given the list just opened, when the footer shows, then nothing is picked and the main button reads "Resend to 0" and is off', async () => {
    await openResendTo();

    const checked = techRows().filter((one) => one.querySelector("input")?.checked);

    expect(checked).toEqual([]);
    expect(words(mainButton() as HTMLElement)).toBe("Resend to 0");
    expect(mainButton()?.disabled).toBe(true);
  });

  it('Given Dani and Carlos are picked, when the footer shows, then the main button reads "Resend to 2"', async () => {
    await openResendTo();

    await pick("Dani", "Carlos");

    expect(words(mainButton() as HTMLElement)).toBe("Resend to 2");
    expect(mainButton()?.disabled).toBe(false);
  });

  it("Given Dani and Carlos are picked, when Resend to 2 is pressed, then `sendOffers` is sent once with `techIds` [Dani, Carlos] in row order", async () => {
    await openResendTo();
    await pick("Carlos", "Dani");

    await press(mainButton());

    expect(sentTo("sendOffers").map((one) => one.body)).toEqual([
      { businessId: A, techIds: [DANI, CARLOS] },
    ]);
  });

  it('Given the send answers 201, when it is done, then the drawer shows the job again and every `["jobs"]` query reads again', async () => {
    await openResendTo();
    await pick("Dani", "Carlos");
    const details = api.detailAsked.length;
    const searches = api.searched.length;

    await press(mainButton());

    expect(drawerText()).toContain("History");
    expect(drawerText()).not.toContain("Picked techs get the offer push again");
    expect(api.detailAsked.length).toBeGreaterThan(details);
    expect(api.searched.length).toBeGreaterThan(searches);
  });

  it('Given the send answers 409 `job_not_open`, when it is done, then the drawer shows the job with "This job was already taken" and the queries read again', async () => {
    api.answers.sendOffers = () => failed("job_not_open");
    await openResendTo();
    await pick("Dani");
    const details = api.detailAsked.length;
    const searches = api.searched.length;

    await press(mainButton());

    expect(drawerText()).toContain("History");
    expect(drawerText()).toContain("This job was already taken");
    expect(drawerText()).not.toContain("Picked techs get the offer push again");
    expect(api.detailAsked.length).toBeGreaterThan(details);
    expect(api.searched.length).toBeGreaterThan(searches);
  });

  it('Given the send answers 400 with `techIds.1`, when it is done, then Carlos\'s row reads "Can\'t get offers now", is unpicked and off, Dani stays picked, and the button reads "Resend to 1"', async () => {
    api.answers.sendOffers = () =>
      failed("validation_failed", [{ path: "techIds.1", message: "Not a tech who can accept" }]);
    await openResendTo();
    await pick("Dani", "Carlos");

    await press(mainButton());

    expect(words(rowFor("Carlos") as HTMLElement)).toContain("Can't get offers now");
    expect(boxOf("Carlos")?.checked).toBe(false);
    expect(boxOf("Carlos")?.disabled).toBe(true);
    expect(boxOf("Dani")?.checked).toBe(true);
    expect(words(mainButton() as HTMLElement)).toBe("Resend to 1");
  });

  it('Given no answer comes, when it is done, then "Couldn\'t resend" shows with Try again, and Try again sends the same `techIds`', async () => {
    api.answers.sendOffers = () => failed("service_unavailable");
    await openResendTo();
    await pick("Dani", "Carlos");

    await press(mainButton());
    const text = drawerText();
    await press(inDialog("Try again"));

    expect(text).toContain("Couldn't resend");
    expect(sentTo("sendOffers").map((one) => one.body)).toEqual([
      { businessId: A, techIds: [DANI, CARLOS] },
      { businessId: A, techIds: [DANI, CARLOS] },
    ]);
  });

  it("Given the send is in flight, when Resend to N is pressed again, then no second call is sent and the button is off", async () => {
    api.answers.sendOffers = () => new Promise(() => undefined);
    await openResendTo();
    await pick("Dani");
    const main = mainButton();

    act(() => {
      main?.click();
      main?.click();
    });
    await settle();

    expect(sentTo("sendOffers")).toHaveLength(1);
    expect(inDialog("Sending")?.getAttribute("aria-disabled")).toBe("true");
  });

  it("Given the free techs read fails, when the list shows, then an error with Try again shows and Resend to N is off", async () => {
    api.answers.getFreeTechs = () => failed("service_unavailable");
    await openResendTo();

    const tryAgain = inDialog("Try again");

    expect(drawerText()).toContain("Resend to");
    expect(tryAgain).toBeDefined();
    expect(mainButton()?.disabled).toBe(true);
  });

  it("Given Cancel is pressed, when the drawer shows, then it is the job again and nothing was sent", async () => {
    await openResendTo();
    await pick("Dani");

    await press(inDialog("Cancel"));

    expect(drawerText()).toContain("History");
    expect(drawerText()).not.toContain("Picked techs get the offer push again");
    expect(sentTo("sendOffers")).toEqual([]);
  });

  it("Given an owner without `job.assign` in the web, when the banner shows, then Resend does not show (B255 rule, display only)", async () => {
    auth.businesses = { [A]: ["job.view_all", "customer.view"] };
    api.search = () => pageOf([heater()]);
    api.detail = detail;
    await open();

    await press(rowOf("Water heater repair"));

    expect(drawerText()).toContain("No tech has accepted yet");
    expect(inDialog("Resend")).toBeUndefined();
  });
});
