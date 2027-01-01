// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Find on the phone" (B934): the real page over a fake API.
import type { CustomerListItem, JobListItem } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  leave,
  open,
  type Page,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import FindRoute from "../../app/find";

vi.mock("../appearance", () => ({ useIsNewLook: () => true }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../brand", async () => (await import("../../../test/screen.fake")).brand());
vi.mock("../customers", async () => vi.importActual<object>("../customers/routes"));
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());
vi.mock("../tech-job", async () => vi.importActual<object>("../tech-job/routes"));
vi.mock("../not-paid", async () => (await import("../../../test/screen.fake")).notPaid());
vi.mock("../invoices", async () => (await import("../../../test/screen.fake")).invoices());

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const OWNER = ["job.view_all", "job.create", "team.manage", "customer.view"];
const FIND = "Find";

const job = (at: number, more: Partial<JobListItem>): JobListItem => ({
  id: `0193b6a0-7c00-7000-8000-00000000010${at}`,
  businessId: A,
  number: 1040 + at,
  status: "accepted",
  urgent: false,
  jobType: { name: "Lock change", icon: "lock" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000d1",
  customerName: "Grace Kim",
  address: "9 Meisel Ave, Springfield, NJ 07081",
  techId: null,
  techName: null,
  start: "2026-12-22T19:00:00.000Z",
  closedAt: null,
  amountCents: null,
  taxCents: 0,
  paymentMethod: null,
  unpaidInvoice: null,
  notPaid: null,
  ...more,
});
const JOBS = [
  job(3, { customerName: "Holly Green", start: "2026-12-23T16:00:00.000Z" }),
  job(2, {}),
  job(1, { status: "done", start: "2026-12-10T19:00:00.000Z", amountCents: 14_000 }),
];
const customer = (at: number, name: string, lastAddress: string | null): CustomerListItem =>
  ({
    id: `0193b6a0-7c00-7000-8000-00000000020${at}`,
    businessId: A,
    name,
    company: null,
    phone: `+1202555030${at}`,
    lastAddress,
    pastJobCount: 1,
    spentCents: 0,
    lastJob: null,
  }) as unknown as CustomerListItem;
const grace = customer(8, "Grace Kim", "9 Meisel Ave, Springfield, NJ 07081");
const tom = customer(7, "Tom Reed", null);

let api: ReturnType<typeof fakeRoutes>;
const bodies = (id: string) =>
  api.asked(id).map((input) => (input as { body?: Record<string, unknown> }).body);

beforeEach(async () => {
  // 10:00 AM in Chicago.
  await start("2026-12-22T16:00:00.000Z");
  seen.businesses = { [A]: OWNER };
  api = fakeRoutes({
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    searchJobs: () =>
      good({ items: JOBS, nextCursor: null, totals: [{ businessId: A, jobs: 5, amountCents: 0 }] }),
    searchCustomers: (input) => {
      const { q } = (input as { body: { q?: string } }).body;
      const items = q === undefined ? [tom, grace] : [grace];
      return good({ items, total: items.length, nextCursor: null });
    },
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

type Row = { title: string; line?: string; typed?: string; end?: object; onPress?: () => void };
const rows = (page: Page) => page.parts("JobRow") as unknown as Row[];
const groups = (page: Page) => page.parts("StepGroup").map(({ title }) => title);
const type = async (page: Page, text: string) => {
  await page.type(FIND, text);
  await settle(300);
};

describe("Find on the phone", () => {
  it("Given nothing is typed, then the latest customers and New job are there, and no job is asked for", async () => {
    const page = await open(FindRoute);

    expect(groups(page)).toEqual(["Latest customers"]);
    expect(rows(page).map(({ title, line }) => [title, line])).toEqual([
      ["Tom Reed", "202-555-0307"],
      ["Grace Kim", "9 Meisel Ave, Springfield"],
    ]);
    expect(page.rows().map(({ title }) => title)).toEqual(["New job"]);
    expect(bodies("searchJobs")).toEqual([]);
  });

  it("Given two letters, then jobs with their time and step, the open ones first, the customers that fit, and New job for the first; the typed part is known", async () => {
    const page = await open(FindRoute);

    await type(page, "gr");

    expect(groups(page)).toEqual(["Jobs", "Customers"]);
    expect(rows(page).map(({ title, line, end, typed }) => [title, line, end, typed])).toEqual([
      [
        "Grace Kim",
        "Lock change, 9 Meisel Ave",
        { top: "1:00 PM", under: "Accepted", underColor: "accepted" },
        "gr",
      ],
      [
        "Holly Green",
        "Lock change, 9 Meisel Ave",
        { top: "Tomorrow, 10:00 AM", under: "Accepted", underColor: "accepted" },
        "gr",
      ],
      [
        "Grace Kim",
        "Lock change, 9 Meisel Ave, Dec 10, 1:00 PM",
        { top: "$140", under: "Done", underColor: "done" },
        "gr",
      ],
      ["Grace Kim", "9 Meisel Ave, Springfield", undefined, "gr"],
    ]);
    expect(page.text()).toContain("2 more. Keep typing to find them.");
    expect(page.rows().map(({ title }) => title)).toEqual(["New job for Grace Kim"]);
  });

  it("Given a phone typed in any way, then its digits are asked for and customers show by number", async () => {
    const page = await open(FindRoute);

    await type(page, "(202) 555-0308");

    expect(bodies("searchJobs").at(-1)).toMatchObject({ q: "2025550308" });
    expect(rows(page).at(-1)?.line).toBe("202-555-0308");
  });

  it("Given a job's number, then its row says the number", async () => {
    const page = await open(FindRoute);

    await type(page, "#1042");

    expect(rows(page)[0]?.line).toBe("Lock change, 9 Meisel Ave, #1042");
  });

  it("Given a job, a customer or New job for them is pressed, then it opens, and no name or number of the search is kept in Find's own address", async () => {
    const page = await open(FindRoute);
    await type(page, "gr");

    rows(page)[0]?.onPress?.();
    rows(page).at(-1)?.onPress?.();
    await page.press("New job for Grace Kim");

    expect(seen.router.push.mock.calls.map(([to]) => to.pathname)).toEqual([
      "/owner-job/[jobId]",
      "/customers/[customerId]",
      "/new-job",
    ]);
    expect(seen.router.push.mock.calls[2]?.[0].params).toMatchObject({
      businessId: A,
      phone: "+12025550308",
    });
  });

  it("Given nothing fits, then what was typed starts a new job, and the latest customers show", async () => {
    api.routes.searchJobs = () => good({ items: [], nextCursor: null, totals: [] });
    api.routes.searchCustomers = (input) => {
      const { q } = (input as { body: { q?: string } }).body;
      const items = q === undefined ? [tom] : [];
      return good({ items, total: items.length, nextCursor: null });
    };
    const page = await open(FindRoute);

    await type(page, "zz");

    expect(page.text()).toContain("Nothing fits “zz”");
    expect(page.text()).toContain("Try a street, or the last digits of a phone.");
    expect(page.rows().map(({ title, line }) => [title, line])).toEqual([
      ["New job for “zz”", "A new customer with this name"],
    ]);
    expect(groups(page)).toEqual(["Latest customers"]);
    expect(rows(page).map(({ title, typed }) => [title, typed])).toEqual([["Tom Reed", undefined]]);
    await page.press("New job for “zz”");
    expect(seen.router.push.mock.calls.at(-1)?.[0]).toMatchObject({
      pathname: "/new-job",
      params: { businessId: A, name: "zz", phone: undefined, address: undefined },
    });

    await type(page, "202-555-9");
    expect(page.rows()[0]?.line).toBe("A new customer with this number");
  });

  it("Given one of the two reads fails, then the other shows, with a line and Try again", async () => {
    api.routes.searchJobs = () => bad("internal_error", 500);
    const page = await open(FindRoute);
    await type(page, "gr");
    const failed = { groups: groups(page), text: page.text() };

    api.routes.searchJobs = () => good({ items: JOBS, nextCursor: null, totals: [] });
    await page.press("Try again");
    await settle();

    expect(failed.groups).toEqual(["Customers"]);
    expect(failed.text).toContain("Some of it didn't load.");
    expect(groups(page)).toEqual(["Jobs", "Customers"]);
  });

  it("Given a person who may not see customers, then those are not asked for", async () => {
    seen.businesses = { [A]: ["job.view_all"] };
    const page = await open(FindRoute);

    await type(page, "gr");

    expect(bodies("searchCustomers")).toEqual([]);
    expect(groups(page)).toEqual(["Jobs"]);
    expect(page.rows()).toEqual([]);
  });
});
