// Spec: agent-os/specs/2026-12-15-0030-web-jobs-table (Search, Quick views and filters, Paging,
// Job drawer, States, Permissions) and agent-os/specs/2026-12-15-0100-web-jobs-reset (B158). The whole page with its hooks in happy-dom: what it asks the
// API as the owner types and presses. No network: getApi is a fake; the signed in person is a fake.
// Dates: Tuesday 2026-12-15 in America/Chicago (CST, UTC-6); Nov 1 2026 00:00 is still CDT (UTC-5).
// Assumed markup: the search box is an <input> with placeholder "Search jobs, customers, or
// addresses"; quick views "All jobs", "Needs dispatch", "In progress", "Paid" and every filter
// choice are buttons with `aria-pressed`; the filter chips are buttons "Status", "Technician",
// "More filters"; the Filter jobs drawer is the shared Drawer (role="dialog", title "Filter jobs")
// with group names Date, Status, Technician, Payment and buttons This week, This month,
// Last month, Open, Done, Canceled, one per tech, Cash, Card, Check, Zelle, Venmo, "Reset",
// "Show N jobs"; the active date chip has a button with aria-label "Remove This week" (×);
// paging arrows have aria-label "Previous page" / "Next page" and `disabled` when off; body rows
// are focusable `<tr>` with `aria-selected`.
import { getCalendar, type JobListItem, type JobSearch, searchJobs } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobsPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a1";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const NAOMI = "0193b6a0-7c00-7000-8000-0000000000a4";
const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000c1";

type Page = {
  items: JobListItem[];
  nextCursor: string | null;
  totals: { businessId: string; jobs: number; amountCents: number }[];
};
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
}));
/** The job detail's fake answer (B157), apart so the fake call stays simple. */
function detailAnswer(input: Record<string, Record<string, unknown>>) {
  api.detailAsked.push({ ...input.params, ...input.query });
  return api.detail ? api.detail() : new Promise(() => undefined);
}
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Record<string, Record<string, unknown>>) => {
      api.routes.push(route);
      api.inputs.push(input);
      if (route.id === "getCalendar") {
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
      if (route.id === "getJobDetail") return detailAnswer(input);
      api.searched.push(input.body ?? {});
      return api.search(input.body ?? {});
    },
  }),
}));
const auth = vi.hoisted(() => ({ businesses: {} as Record<string, string[]> }));
vi.mock("../../auth", () => ({ useBusinesses: () => auth.businesses }));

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
    ...parts,
  };
};

const pageOf = (items: JobListItem[], jobs = items.length, nextCursor: string | null = null) =>
  ({
    ok: true,
    value: {
      items,
      nextCursor,
      totals: jobs > 0 ? [{ businessId: A, jobs, amountCents: 0 }] : [],
    } satisfies Page,
  }) as Answer;

/** 40 jobs: page one is 25 with cursor "c2", page two the last 15. */
const fortyJobs = () => {
  const all = Array.from({ length: 40 }, (_, i) =>
    job({ jobType: { name: `Job ${i + 1}`, icon: "key" } }),
  );
  return (body: Record<string, unknown>) =>
    body.cursor === "c2" ? pageOf(all.slice(25), 40, null) : pageOf(all.slice(0, 25), 40, "c2");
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
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const inDialog = (name: string) => {
  const panel = dialog();
  return panel ? named(panel, name) : undefined;
};
const searchBox = () =>
  host.querySelector<HTMLInputElement>('input[placeholder="Search jobs, customers, or addresses"]');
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
  await press(button("More filters"));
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
  // Two businesses giving `job.view_all`; the page shows the first by id (A).
  auth.businesses = { [B]: ["job.view_all"], [A]: ["job.view_all"] };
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
    const asked = api.inputs.filter((_, i) => api.routes[i] === searchJobs);
    expect(index).toBeGreaterThan(-1);
    expect(searchJobs.method).toBe("post");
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
    expect(button("All jobs")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("Given the owner picks Needs dispatch, In progress or Paid, when the search is asked, then `statuses` is `new, offered` / `accepted, on_the_way, arrived` / `done`", async () => {
    await open();

    await press(button("Needs dispatch"));
    const dispatch = lastSearch().statuses;
    await press(button("In progress"));
    const moving = lastSearch().statuses;
    await press(button("Paid"));
    const paid = lastSearch().statuses;

    expect(dispatch).toEqual(["new", "offered"]);
    expect(moving).toEqual(["accepted", "on_the_way", "arrived"]);
    expect(paid).toEqual(["done"]);
    expect(button("Paid")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("Given the owner picks Status Open, when the search is asked, then `statuses` is `new, offered, accepted, on_the_way, arrived` and no quick view is active", async () => {
    await open();
    await openFilters();

    await press(inDialog("Open"));

    expect(lastSearch().statuses).toEqual(["new", "offered", "accepted", "on_the_way", "arrived"]);
    for (const name of ["All jobs", "Needs dispatch", "In progress", "Paid"]) {
      expect(button(name)?.getAttribute("aria-pressed")).toBe("false");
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

  it("Given the Status, Technician or More filters chip, when the owner presses it, then the Filter jobs drawer opens with Date, Status, Technician and Payment groups", async () => {
    await open();

    for (const chip of ["Status", "Technician", "More filters"]) {
      await press(button(chip));
      const panel = dialog();
      const text = panel ? words(panel) : "";
      for (const group of ["Filter jobs", "Date", "Status", "Technician", "Payment"]) {
        expect(text, `${chip} opens ${group}`).toContain(group);
      }
      await press(inDialog("Close"));
      expect(dialog()).toBeNull();
    }
  });

  it('Given filters are on, when the owner presses Reset, then every filter and the quick view go back to All jobs; given totals of 23, the drawer button reads "Show 23 jobs" and closes the drawer', async () => {
    api.search = () => pageOf([job()], 23);
    await open();
    await press(button("Paid"));
    await openFilters();
    await press(inDialog("Dani"));
    await press(inDialog("Cash"));
    await press(inDialog("This week"));

    await press(inDialog("Reset"));

    const body = lastSearch();
    for (const field of ["statuses", "techIds", "paymentMethods", "from", "to", "q"]) {
      expect(field in body, field).toBe(false);
    }
    expect(button("All jobs")?.getAttribute("aria-pressed")).toBe("true");
    await press(inDialog("Show 23 jobs"));
    expect(dialog()).toBeNull();
  });
});

describe("jobs page paging", () => {
  it('Given totals of 40 jobs and a first page of 25 with a next cursor, when the footer shows, then it reads "Showing 1–25 of 40 jobs", back is off and ahead is on', async () => {
    api.search = fortyJobs();

    await open();

    expect(shown()).toContain("Showing 1–25 of 40 jobs");
    expect(button("Previous page")?.hasAttribute("disabled")).toBe(true);
    expect(button("Next page")?.hasAttribute("disabled")).toBe(false);
  });

  it('Given the owner presses ahead, when the next page is asked, then it carries the last answer\'s cursor; then the footer reads "Showing 26–40 of 40 jobs", ahead is off, and back asks page one again', async () => {
    api.search = fortyJobs();
    await open();

    await press(button("Next page"));
    const ahead = lastSearch();
    const footer = shown();
    const aheadOff = button("Next page")?.hasAttribute("disabled");
    const before = api.searched.length;
    await press(button("Previous page"));

    expect(ahead.cursor).toBe("c2");
    expect(footer).toContain("Showing 26–40 of 40 jobs");
    expect(aheadOff).toBe(true);
    expect(shown()).toContain("Showing 1–25 of 40 jobs");
    expect(api.searched.length).toBeGreaterThan(before);
    expect("cursor" in lastSearch()).toBe(false);
  });

  it("Given the owner is on page two, when a filter or the search text changes, then page one is asked (no cursor)", async () => {
    api.search = fortyJobs();
    await open();
    await press(button("Next page"));

    await press(button("Needs dispatch"));
    const afterFilter = lastSearch();
    await press(button("Next page"));
    type("Belmont");
    await wait(300);
    await settle();

    expect(afterFilter.statuses).toEqual(["new", "offered"]);
    expect("cursor" in afterFilter).toBe(false);
    expect(lastSearch().q).toBe("Belmont");
    expect("cursor" in lastSearch()).toBe(false);
  });
});

describe("jobs page job drawer", () => {
  it('Given the table, when the owner clicks a row or presses Enter on it, then the job drawer opens with the job type as title, the status pill, the start in the business time zone, customer name and address, and the tech (or "No technician assigned"), and the row shows selected', async () => {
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
    await open();

    await press(rowOf("Drain cleaning"));
    const panel = dialog();
    const title = panel?.querySelector("h2")?.textContent;
    const text = panel ? words(panel) : "";
    const selected = rowOf("Drain cleaning")?.getAttribute("aria-selected");
    await press(inDialog("Close"));
    const rekey = rowOf("Rekey");
    if (!rekey) throw new Error("no Rekey row");
    key(rekey, "Enter");
    await settle();

    expect(title).toBe(`Drain cleaning · ${jobNumber(1001)}`);
    for (const part of [
      "Accepted",
      "Dec 15, 9:30 PM",
      "Alexandra Montgomery-Williams",
      "5925 Belmont Ave",
      "Naomi",
    ]) {
      expect(text).toContain(part);
    }
    expect(selected).toBe("true");
    expect(dialog()?.querySelector("h2")?.textContent).toBe(`Rekey · ${jobNumber(1001)}`);
    expect(words(dialog() as HTMLElement)).toContain("No technician assigned");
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
    await open();

    await press(rowOf("Drain cleaning"));

    const text = words(dialog() as HTMLElement);
    expect(text).toContain("$245.00");
    expect(text).toContain("Cash");
    expect(text).toContain("Dec 15, 2:10 PM");
  });

  it("Given the drawer is open, when the owner presses Esc or ×, then it closes and focus goes back to the row (DOM test)", async () => {
    api.search = () => pageOf([job({ jobType: { name: "Drain cleaning", icon: "wrench" } })]);
    await open();
    const row = rowOf("Drain cleaning") as HTMLTableRowElement;

    act(() => row.focus());
    key(row, "Enter");
    await settle();
    key(dialog() as HTMLElement, "Escape");
    await settle();
    const afterEsc = document.activeElement;
    act(() => row.focus());
    key(row, "Enter");
    await settle();
    await press(inDialog("Close"));

    expect(afterEsc).toBe(rowOf("Drain cleaning"));
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(rowOf("Drain cleaning"));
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
    await press(button("Paid"));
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

  it('Given no filter or search is on and the business has no job, when the page shows, then "No jobs match these filters" shows without Clear filters', async () => {
    api.search = () => pageOf([]);

    await open();

    expect(shown()).toContain("No jobs match these filters");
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

  it("Given the owner paged ahead, picked tech Dani, typed a search and opened a row in business A, when the business in view changes to B, then B's first search has no cursor, no `techIds` and no `q`, the search box is empty and no row is open", async () => {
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
    await press(button("Next page"));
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
    expect(host.querySelector('tr[aria-selected="true"]')).toBeNull();
  });

  it("Given a row is open, when the owner pages ahead and back, then no row is open", async () => {
    api.search = fortyJobs();
    await open();
    await press(host.querySelector<HTMLElement>("tbody tr"));
    expect(dialog()).not.toBeNull();

    await press(button("Next page"));
    await press(button("Previous page"));

    expect(dialog()).toBeNull();
    expect(host.querySelector('tr[aria-selected="true"]')).toBeNull();
  });

  it("Given a row is open, when the owner changes a filter, then no row is open", async () => {
    const one = job({ status: "new", jobType: { name: "Rekey", icon: "key" } });
    api.search = () => pageOf([one]);
    await open();
    await press(rowOf("Rekey"));
    expect(dialog()).not.toBeNull();

    await press(button("Needs dispatch"));

    expect(lastSearch().statuses).toEqual(["new", "offered"]);
    expect(dialog()).toBeNull();
    expect(host.querySelector('tr[aria-selected="true"]')).toBeNull();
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
        customer: {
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
        ...parts,
      },
    },
  });

  it("Given a job row is opened, when the detail loads, then the Customer card shows name · phone, address and notes, and the Timeline card shows a line per change with its time in the business zone", async () => {
    const row = heater();
    api.search = () => pageOf([row]);
    api.detail = detailOf({});
    await open();

    await press(rowOf("Water heater repair"));

    const text = words(dialog() as HTMLElement);
    expect(api.detailAsked).toEqual([{ jobId: row.id, businessId: A }]);
    for (const part of [
      "John Reed · (347) 555-0190",
      "7101 Shore Rd, Bay Ridge 11209",
      "No hot water since last night. Has a dog.",
      "Timeline",
      "Everything that happened on this job",
      "Created by Avi · source Google",
      "2:36 PM",
      "Accepted · Dani",
      "2:40 PM",
    ]) {
      expect(text).toContain(part);
    }
  });

  it('Given no customer.view (customer null), when the drawer shows, then the Customer card reads "No access to customer details"', async () => {
    api.search = () => pageOf([heater()]);
    api.detail = detailOf({ customer: null });
    await open();

    await press(rowOf("Water heater repair"));

    const text = words(dialog() as HTMLElement);
    expect(text).toContain("No access to customer details");
    expect(text).not.toContain("Jordan Lee");
  });

  it('Given the detail is loading or failed, when the drawer shows, then "Loading details…" or "Details couldn\'t load" with Try again shows, and the row\'s status, When and Technician still show', async () => {
    api.search = () => pageOf([heater()]);
    let fail: (answer: unknown) => void = () => undefined;
    api.detail = () =>
      new Promise((resolve) => {
        fail = resolve;
      });
    await open();

    await press(rowOf("Water heater repair"));
    const loading = words(dialog() as HTMLElement);
    fail({ ok: false, error: { code: "internal" } });
    await settle();
    const failed = words(dialog() as HTMLElement);
    const asked = api.detailAsked.length;
    api.detail = detailOf({});
    await press(inDialog("Try again"));

    expect(loading).toContain("Loading details…");
    expect(failed).toContain("Details couldn't load");
    for (const part of ["Accepted", "Dec 15, 10:00 AM", "Dani"]) {
      expect(loading).toContain(part);
      expect(failed).toContain(part);
    }
    expect(api.detailAsked.length).toBe(asked + 1);
    expect(words(dialog() as HTMLElement)).toContain("John Reed · (347) 555-0190");
  });
});
