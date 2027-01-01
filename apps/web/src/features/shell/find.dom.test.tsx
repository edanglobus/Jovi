// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Find on the web, B911): Find on the real shell, in happy-dom.
// No network: getApi is a fake that answers by route id. Now is 9:00 AM, Friday Dec 18 2026, Chicago.
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { stubWindowWidth } from "../../../test/match-media.fake";
import { loadFind } from "../find";
import { loadNewJob } from "../new-job";
import { AppShell } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000b1";
const GRACE = "0193b6a0-7c00-7000-8000-0000000000c1";
const OWNER = [
  "job.view_all",
  "job.create",
  "customer.view",
  "balance.view_all",
  "business.manage",
];

type Body = { q?: string; businessId?: string } | undefined;
const api = vi.hoisted(() => ({
  calls: [] as { route: string; body: unknown }[],
  answers: {} as Record<string, (body: never) => unknown>,
}));
vi.mock("../../config", () => ({ getConfig: () => ({}) }));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id: string }, input?: { body?: unknown }) => {
      api.calls.push({ route: route.id, body: input?.body });
      const answer = api.answers[route.id];
      return answer
        ? answer(input?.body as never)
        : { ok: false, error: { code: "internal", message: "internal" } };
    },
  }),
}));
vi.mock("../auth", () => ({
  useBusinesses: () => ({ [A]: OWNER }),
  useUserId: () => "user-1",
  getWebAuth: () => ({ liveJobs: undefined }),
}));

const ok = (value: unknown) => ({ ok: true, value });
const jobs = [
  {
    id: JOB,
    businessId: A,
    number: 1042,
    status: "accepted",
    urgent: false,
    jobType: { name: "Rekey", icon: "key" },
    customerId: GRACE,
    customerName: "Grace Kim",
    address: "9 Meisel Ave, Springfield",
    start: "2026-12-18T19:00:00Z",
  },
];
const customers = [
  {
    id: GRACE,
    businessId: A,
    name: "Grace Kim",
    company: null,
    phone: "+12025550142",
    lastAddress: "9 Meisel Ave, Springfield",
    pastJobCount: 1,
    spentCents: 0,
    lastJob: { start: "2026-12-01T16:00:00Z", jobType: "Rekey" },
  },
];
/** The first two of Jobs: one has no tech, one is done and not paid. */
const needing = [
  {
    ...jobs[0],
    id: "need1",
    status: "new",
    customerName: "Dean Fox",
    address: "43 Linden Ave, Springfield",
    start: "2026-12-18T16:03:00Z",
    day: "2026-12-18",
    needsYou: "no_tech",
    lateSince: null,
    tech: null,
    close: null,
  },
  {
    ...jobs[0],
    id: "need2",
    status: "done",
    customerName: "Carla Mendes",
    day: "2026-12-17",
    needsYou: "not_paid",
    lateSince: null,
    tech: null,
    close: null,
    notPaid: { totalCents: 18000 },
  },
];
const fits = (body: Body) =>
  body?.q === undefined || "grace kim 2025550142".includes(body.q.toLowerCase());

let host: HTMLElement;
let root: Root;
const onGo = vi.fn();

const settle = (ms = 0) =>
  act(async () => {
    await new Promise((done) => setTimeout(done, ms));
  });
async function mount({
  isNewLook = true,
  held = OWNER,
  businesses = { [A]: held },
}: {
  isNewLook?: boolean;
  held?: string[];
  businesses?: Record<string, string[]>;
} = {}) {
  await act(async () =>
    root.render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AppShell pathname="/" businesses={businesses as never} isNewLook={isNewLook} onGo={onGo}>
          <p>The page</p>
        </AppShell>
      </QueryClientProvider>,
    ),
  );
  await settle();
}
const keysDown = async (parts: KeyboardEventInit) => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...parts });
  await act(async () => {
    (document.activeElement ?? document.body).dispatchEvent(event);
  });
  await settle(30);
  await settle();
  return event;
};
const openByKeys = () => keysDown({ key: "k", ctrlKey: true });
const box = () => document.querySelector<HTMLElement>('[role="dialog"][aria-label="Find"]');
const field = () => box()?.querySelector("input") as HTMLInputElement;
const words = (node: Element | null | undefined) =>
  (node?.textContent ?? "").replace(/\s+/g, " ").trim();
const rows = () => [...(box()?.querySelectorAll('[role="option"]') ?? [])];
const marked = () => words(box()?.querySelector('[aria-selected="true"]'));
async function type(text: string, wait = 300) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle(wait);
  // What was asked for is drawn a moment after each of its steps.
  await settle();
  await settle();
}
const asked = (route: string) => api.calls.filter((one) => one.route === route);
const findButton = () =>
  [...document.querySelectorAll("button")].find((one) => one.getAttribute("aria-label") === "Find");

beforeAll(async () => {
  await Promise.all([loadNewJob(), loadFind()]);
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T15:00:00Z") });
  api.calls.length = 0;
  api.answers = {
    getCalendar: () => ok({ timeZone: "America/Chicago", techs: [], jobs: [] }),
    searchJobs: (body: Body) => {
      const items = fits(body) ? jobs : [];
      return ok({ items, nextCursor: null, totals: [{ businessId: A, jobs: items.length }] });
    },
    searchJobsTable: () =>
      ok({ items: needing, nextCursor: null, groups: [], timeZone: "America/Chicago" }),
    searchCustomers: (body: Body) => {
      const items = fits(body) ? customers : [];
      return ok({ items, nextCursor: null, total: items.length });
    },
  };
  onGo.mockReset();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  onlineManager.setOnline(true);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Find opens and closes", () => {
  it("Given the sidebar, then Find is its first line and says its keys; a press opens it with the focus in the field", async () => {
    await mount();
    const nav = document.querySelector("nav");
    const lines = [...(nav?.querySelectorAll("a, button[aria-keyshortcuts]") ?? [])];
    expect(words(lines[0])).toBe("FindCtrl K");
    expect(lines[0]?.getAttribute("aria-keyshortcuts")).toBe("Control+K");
    findButton()?.focus();
    await act(async () => findButton()?.click());
    await settle(30);
    expect(document.activeElement).toBe(field());

    await keysDown({ key: "Escape" });
    expect(document.activeElement).toBe(findButton());
  });

  it("Given a Mac, then its keys are the Command ones", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Macintosh)");
    await mount();
    expect(words(findButton())).toBe("Find⌘K");
    await keysDown({ key: "k", ctrlKey: true });
    expect(box()).toBeNull();
    await keysDown({ key: "k", metaKey: true });
    expect(box()).not.toBeNull();
  });

  it("Given the keys, then Find opens, the browser's own search does not, and the keys again or Escape close it", async () => {
    await mount();
    const event = await openByKeys();
    expect(event.defaultPrevented).toBe(true);
    expect(box()).not.toBeNull();
    await openByKeys();
    expect(box()).toBeNull();

    await openByKeys();
    await keysDown({ key: "Escape" });
    expect(box()).toBeNull();
  });

  it("Given New job is open, then the keys do nothing", async () => {
    await mount();
    const newJob = [...document.querySelectorAll("button")].find((one) => words(one) === "New job");
    await act(async () => newJob?.click());
    await settle();
    await openByKeys();

    expect(box()).toBeNull();
  });

  it("Given a phone's window, then Find is in the menu", async () => {
    stubWindowWidth(390);
    await mount();
    expect(findButton()).toBeUndefined();
    const more = [...document.querySelectorAll("button")].find((one) => words(one) === "More");
    await act(async () => more?.click());
    await settle();
    await act(async () => findButton()?.click());
    await settle(30);

    expect(box()).not.toBeNull();
  });

  it("Given the new look is off, then there is no Find and the keys are the browser's", async () => {
    await mount({ isNewLook: false });
    expect(findButton()).toBeUndefined();
    expect((await openByKeys()).defaultPrevented).toBe(false);
    expect(box()).toBeNull();
  });
});

describe("What Find finds", () => {
  it("Given nothing typed, then New job, the jobs that need the owner, the latest customers with their phone, and the pages the menu does not have", async () => {
    await mount();
    await openByKeys();
    await settle();

    expect(rows().map(words)).toEqual([
      "New job",
      "Dean Fox Rekey, 43 Linden Ave, 10:03 AM Needs a tech",
      "Carla Mendes Rekey, $180 Not paid",
      "Grace Kim 9 Meisel Ave, Springfield 202-555-0142",
      "Job types",
      "My account",
      "Appearance",
      "Help",
    ]);
    expect(asked("searchJobsTable")[0]?.body).toMatchObject({ businessId: A, needsYou: true });
    expect(asked("searchJobs")).toEqual([]);
    await act(async () => (rows()[1] as HTMLElement).click());
    expect(onGo).toHaveBeenCalledWith("/jobs?job=need1");
  });

  it("Given those can't be read, then New job and the pages are there, and nothing is said", async () => {
    api.answers = {};
    await mount();
    await openByKeys();
    await settle();

    expect(rows().map(words)).toEqual(["New job", "Job types", "My account", "Appearance", "Help"]);
    expect(words(box())).not.toContain("didn't load");
  });

  it("Given a name, then the job, the customer and New job for them, the typed part marked; Enter opens the job", async () => {
    await mount();
    await openByKeys();
    await type("gra");

    expect(rows().map(words)).toEqual([
      `Grace Kim Rekey, 9 Meisel Ave, #${1042} 1:00 PM Accepted`,
      "Grace Kim 202-555-0142, 9 Meisel Ave, Rekey",
      "New job for Grace Kim",
    ]);
    expect(words(rows()[0]?.querySelector(".text-text-link"))).toBe("Gra");
    expect(asked("searchJobs")[0]?.body).toMatchObject({ businessId: A, q: "gra" });
    await keysDown({ key: "Enter" });

    expect(onGo).toHaveBeenCalledWith(`/jobs?job=${JOB}`);
    expect(box()).toBeNull();
  });

  it("Given the arrows, then they move over the groups and around; Enter opens the customer", async () => {
    await mount();
    await openByKeys();
    await type("gra");
    await keysDown({ key: "ArrowUp" });
    expect(marked()).toBe("New job for Grace Kim");
    await keysDown({ key: "ArrowDown" });
    await keysDown({ key: "ArrowDown" });
    await keysDown({ key: "Enter" });

    expect(onGo).toHaveBeenCalledWith(`/customers?customer=${GRACE}`);
  });

  it("Given New job for a customer, then the form opens with them in it, and Find is gone", async () => {
    api.answers.lookupCustomer = () => ok({ customer: null });
    await mount();
    await openByKeys();
    await type("202-555");
    expect(asked("searchCustomers").at(-1)?.body).toMatchObject({ q: "202555" });
    await act(async () => (rows().at(-1) as HTMLElement).click());
    await settle(30);

    expect(box()).toBeNull();
    const phone = document.querySelector<HTMLInputElement>('input[name="phone"]');
    expect(phone?.value).toBe("202-555-0142");
    expect(onGo).not.toHaveBeenCalled();
  });

  it("Given a page's name, then Enter goes to it", async () => {
    await mount();
    await openByKeys();
    await type("appe");
    expect(rows().map(words)).toEqual(["Appearance", "New job"]);
    await keysDown({ key: "Enter" });

    expect(onGo).toHaveBeenCalledWith("/settings/appearance");
  });

  it("Given it still looks, then Enter waits for the answer", async () => {
    await mount();
    await openByKeys();
    await type("gra", 0);
    await keysDown({ key: "Enter" });

    expect(box()).not.toBeNull();
    expect(onGo).not.toHaveBeenCalled();
  });

  it("Given nothing fits, then what was typed starts a new job, and the latest customers show", async () => {
    await mount();
    await openByKeys();
    await type("zzz");

    expect(words(box())).toContain(
      "Nothing fits “zzz”Try a street, or the last digits of a phone.",
    );
    expect(rows().map(words)).toEqual([
      "New job for “zzz” A new customer with this name",
      "Grace Kim 9 Meisel Ave, Springfield 202-555-0142",
    ]);
    await act(async () => (rows()[0] as HTMLElement).click());
    await settle(30);
    expect(box()).toBeNull();
    expect(words(document.querySelector('[role="dialog"]'))).toContain("New customer, zzz");
  });

  it("Given the jobs can't be read, then the customers show, with Try again", async () => {
    const works = api.answers.searchJobs as () => unknown;
    api.answers.searchJobs = () => ({ ok: false, error: { code: "internal", message: "" } });
    await mount();
    await openByKeys();
    await type("gra");
    expect(rows().map(words)[0]).toContain("202-555-0142");
    expect(words(box())).toContain("Some of it didn't load.");
    api.answers.searchJobs = works;
    const again = [...(box()?.querySelectorAll("button") ?? [])].find(
      (one) => words(one) === "Try again",
    );
    await act(async () => again?.click());
    await settle(30);

    expect(rows()).toHaveLength(3);
    expect(document.activeElement).toBe(field());
    expect(words(box())).not.toContain("didn't load");
  });

  it("Given a person who may not see customers, then they are not asked for", async () => {
    await mount({ held: ["job.view_all"] });
    await openByKeys();
    await type("gra");

    expect(asked("searchJobs")).toHaveLength(1);
    expect(asked("searchCustomers")).toEqual([]);
    expect(rows()).toHaveLength(1);
  });

  it("Given a person who may not see every job, then no job is asked for", async () => {
    await mount({ held: ["customer.view", "job.create"] });
    await openByKeys();
    await type("gra");

    expect(asked("searchJobs")).toEqual([]);
    expect(rows().map(words)).toEqual(["New job for “gra” A new customer with this name"]);
  });

  it("Given two businesses, then both searches ask the one whose jobs and customers the pages show", async () => {
    const B = "0193b6a0-7c00-7000-8000-00000000000b";
    await mount({ businesses: { [A]: ["customer.view"], [B]: OWNER } });
    await openByKeys();
    await type("gra");

    expect(asked("searchJobs")[0]?.body).toMatchObject({ businessId: B });
    expect(asked("searchCustomers")[0]?.body).toMatchObject({ businessId: B });
  });

  it("Given no connection, then it says so, not that nothing fits", async () => {
    await mount();
    await openByKeys();
    await act(async () => onlineManager.setOnline(false));
    await type("gra");

    expect(words(box())).toContain("No connection.");
    expect(words(box())).not.toContain("Nothing fits");
    await act(async () => onlineManager.setOnline(true));
  });

  it("Given what is typed, then the page's address never has it", async () => {
    await mount();
    const before = window.location.href;
    await openByKeys();
    await type("gra");

    expect(window.location.href).toBe(before);
    expect(onGo).not.toHaveBeenCalled();
  });

  it("Given Find is opened again, then what was typed is gone", async () => {
    await mount();
    await openByKeys();
    await type("gra");
    await openByKeys();
    await openByKeys();

    expect(field().value).toBe("");
  });
});
