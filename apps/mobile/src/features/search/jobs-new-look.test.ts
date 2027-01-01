// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Jobs on the phone" (B948): the real Jobs list in the new look over
// a fake API. The list before it: jobs-screen.test.ts, jobs-not-paid.test.ts.
import type { JobsTableRow } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  held,
  leave,
  open,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { ListState } from "./components/ListState";
import { noFilters } from "./jobs-tab";
import { JobsList } from "./screens/JobsList";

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
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  ...(await vi.importActual<object>("../shell/sheet-handoff")),
}));
vi.mock("../brand", async () => (await import("../../../test/screen.fake")).brand());
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());
vi.mock("../tech-job", async () => vi.importActual<object>("../tech-job/routes"));
vi.mock("../not-paid", async () => (await import("../../../test/screen.fake")).notPaid());
vi.mock("../invoices", async () => (await import("../../../test/screen.fake")).invoices());

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const TODAY = "2026-12-22";
const OWNER = ["job.create", "job.view_all", "job.close", "team.manage"];
const TECH = ["balance.view_own", "job.close", "job.update_status"];

const notPaid: JobsTableRow = {
  id: "0193b6a0-7c00-7000-8000-000000000101",
  businessId: A,
  number: 1042,
  status: "done",
  urgent: false,
  jobType: { name: "Lock change", icon: "lock" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000d1",
  customerName: "Grace Kim",
  address: "12 Oak St",
  techId: "0193b6a0-7c00-7000-8000-0000000000d2",
  techName: "Dani",
  start: "2026-12-19T16:00:00.000Z",
  closedAt: "2026-12-19T17:00:00.000Z",
  amountCents: null,
  paymentMethod: null,
  unpaidInvoice: null,
  notPaid: { amountCents: 9500, taxBasisPoints: 825, taxCents: 784, totalCents: 10284 },
  day: "2026-12-19",
  quotedPriceCents: null,
  needsYou: "unpaid",
  lateSince: null,
  techPhone: null,
};

const noPrice: JobsTableRow = {
  ...notPaid,
  notPaid: { amountCents: null, taxBasisPoints: null, taxCents: null, totalCents: null },
};

const table = (items: JobsTableRow[]) =>
  good({
    items,
    nextCursor: null,
    timeZone: "America/Chicago",
    today: TODAY,
    // One line per day; null: Needs you.
    groups: [...new Set(items.map((item) => (item.needsYou ? null : item.day)))].map((day) => ({
      day,
      jobs: items.filter((item) => (item.needsYou ? null : item.day) === day).length,
      totalCents: 10284,
    })),
    totals: {
      jobs: items.length,
      totalCents: 10284,
      paidCents: 0,
      unpaidCents: 10284,
      stillToDoCents: 0,
    },
    needsYouJobs: items.length,
    allJobs: 23,
  });

const isOpen = { closedAt: null, notPaid: null, needsYou: null, day: TODAY } as const;
const at = (hour: string) => `2026-12-22T${hour}:00.000Z`;
const noTech: JobsTableRow = {
  ...notPaid,
  ...isOpen,
  id: "0193b6a0-7c00-7000-8000-000000000102",
  customerName: "Nina Patel",
  status: "new",
  needsYou: "no_tech",
  techId: null,
  techName: null,
  start: at("21:00"),
};
const arrived: JobsTableRow = {
  ...notPaid,
  ...isOpen,
  id: "0193b6a0-7c00-7000-8000-000000000103",
  customerName: "Lucy Hale",
  status: "arrived",
  start: at("19:00"),
};
const done: JobsTableRow = {
  ...notPaid,
  id: "0193b6a0-7c00-7000-8000-000000000104",
  customerName: "Tom Reed",
  notPaid: null,
  needsYou: null,
  day: TODAY,
  start: at("15:00"),
  amountCents: 14_000,
  paymentMethod: "card",
};

let rows: JobsTableRow[];
let api: ReturnType<typeof fakeRoutes>;
beforeEach(async () => {
  await start("2026-12-22T20:10:00.000Z");
  seen.businesses = { [A]: OWNER };
  rows = [notPaid, noTech, arrived, done];
  api = fakeRoutes({
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    searchJobsTable: () => table(rows),
    searchJobs: () => good({ items: rows, nextCursor: null, totals: [] }),
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

type Row = { title: string; line: string; lineColor?: string; end?: object; action?: object };
const rowOf = (page: Awaited<ReturnType<typeof open>>, title: string) =>
  (page.parts("JobRow") as unknown as Row[]).find((row) => row.title === title);
const groups = (page: Awaited<ReturnType<typeof open>>) =>
  page.parts("StepGroup").map(({ title, color }) => [title, color]);

describe("Jobs in the new look", () => {
  it("Given jobs at several steps, then each group has the color of what it holds and each row its step's word", async () => {
    const page = await open(JobsList);

    expect(groups(page)[0]).toEqual(["Needs you", "needsTech"]);
    expect(groups(page)).toEqual(
      expect.arrayContaining([
        ["Needs you", "needsTech"],
        ["Now", "arrived"],
        ["Done today", "done"],
      ]),
    );
    expect(rowOf(page, "Lucy Hale")).toMatchObject({
      line: "Lock change, Dani",
      end: { top: "1:00 PM", under: "Arrived", underColor: "arrived" },
    });
  });

  it("Given a job closed as not paid and one with no price, then the row says it in red, with Mark paid", async () => {
    const page = await open(JobsList);
    expect(rowOf(page, "Grace Kim")).toMatchObject({
      line: "Lock change, $102.84 not paid, Dec 19",
      lineColor: "late",
      action: { label: "Mark paid", spoken: "Mark paid for Grace Kim, Lock change" },
    });
    await leave();

    rows = [noPrice];
    const next = await open(JobsList);
    expect(rowOf(next, "Grace Kim")?.line).toBe("Lock change, not paid, no price yet, Dec 19");
  });

  it("Given a job with no tech, then its line is quiet: the button says it", async () => {
    seen.businesses = { [A]: [...OWNER, "job.assign"] };
    const page = await open(JobsList);
    expect(rowOf(page, "Nina Patel")).toMatchObject({
      line: "Lock change, 3:00 PM, no tech yet",
      lineColor: undefined,
      action: { label: "Assign" },
    });
  });

  it("Given jobs done today, when Show is pressed, then they show with what was paid", async () => {
    const page = await open(JobsList);
    expect(rowOf(page, "Tom Reed")).toBeUndefined();
    await page.press("Show jobs done today");
    expect(rowOf(page, "Tom Reed")).toMatchObject({ end: { top: "$140", under: "Done" } });
  });

  it("Given Not paid is pressed, then its pill is red and one red group has the sum, the money and its day in each line", async () => {
    rows = [
      { ...notPaid, needsYou: null, day: TODAY },
      {
        ...noPrice,
        id: `${notPaid.id.slice(0, -1)}9`,
        customerName: "Omar Haddad",
        needsYou: null,
      },
    ];
    const page = await open(JobsList);
    const chips = () =>
      page.parts("FilterChips")[0] as unknown as {
        chips: { id: string; on: boolean; color?: string }[];
      };
    await page.pick("Not paid");
    expect(chips().chips.find(({ id }) => id === "unpaid")).toMatchObject({
      on: true,
      color: "late",
    });
    expect(page.parts("StepGroup")).toHaveLength(1);
    expect(page.parts("StepGroup")[0]).toMatchObject({
      title: "Not paid",
      color: "late",
      end: "$102.84",
    });
    expect(rowOf(page, "Grace Kim")).toMatchObject({
      line: "Lock change, $102.84",
      lineColor: "late",
      action: { label: "Mark paid" },
    });
    expect(rowOf(page, "Omar Haddad")?.line).toBe("Lock change, no price yet, Dec 19");
  });

  it("Given a slow answer to Not paid, then the rows before it never stand under a red Not paid title", async () => {
    const page = await open(JobsList);
    const wait = held();
    const answer = api.routes.searchJobsTable;
    api.routes.searchJobsTable = wait.route;
    await page.pick("Not paid");
    expect(page.parts("StepGroup").map(({ title }) => title)).not.toContain("Not paid");
    rows = [{ ...notPaid, needsYou: null, day: TODAY }];
    wait.answer(answer?.({}));
    await settle();
    expect(groups(page)).toEqual([["Not paid", "late"]]);
  });

  it("Given a tech, then their own rows say the place, and a job they closed as not paid is red", async () => {
    seen.businesses = { [A]: TECH };
    rows = [
      { ...arrived, techId: null },
      { ...notPaid, start: at("15:00") },
    ];
    const page = await open(JobsList);
    expect(rowOf(page, "Lucy Hale")?.line).toBe("Lock change, 12 Oak St");
    expect(rowOf(page, "Grace Kim")).toMatchObject({ lineColor: "late" });
  });

  it("Given a job whose tech is late, then its line is red and Call stays", async () => {
    rows = [
      {
        ...arrived,
        status: "accepted",
        needsYou: "late",
        lateSince: at("19:00"),
        techPhone: "+13125550142",
      },
    ];
    const page = await open(JobsList);
    expect(rowOf(page, "Lucy Hale")).toMatchObject({
      lineColor: "late",
      action: { label: "Call" },
    });
  });

  it("Given a moved job, then its row still says the day it was for", async () => {
    rows = [{ ...arrived, plannedStart: "2026-12-13T16:00:00.000Z" }];
    const page = await open(JobsList);
    expect(rowOf(page, "Lucy Hale")?.line).toBe("Lock change, Dani, Originally Dec 13");
  });

  it("Given Mark paid is pressed, then its sheet's X is the way out: no Cancel under it", async () => {
    const page = await open(JobsList);
    await page.press("Mark paid");
    expect(page.parts("BottomSheet")).toHaveLength(1);
    expect(page.canPress("Cancel")).toBe(false);
  });

  it("Given Jobs opens, then All, To do, Done and Not paid stand first, and To do and Done ask for their jobs", async () => {
    const page = await open(JobsList);
    expect(page.chips()).toEqual(["All", "To do", "Done", "Not paid", "Filters"]);
    const lastAsk = () => api.asked("searchJobsTable").at(-1)?.body;

    await page.pick("Done");
    expect(lastAsk()).toMatchObject({ statuses: ["done"] });
    await page.pick("To do");
    expect(lastAsk()?.statuses).toEqual(expect.arrayContaining(["new", "accepted", "arrived"]));
    expect(lastAsk()?.statuses).not.toContain("done");
    await page.pick("All");
    expect(lastAsk()).not.toHaveProperty("statuses");
  });

  describe("Mark paid", () => {
    const sent = () => api.asked("markJobPaid").map(({ body }) => body);
    beforeEach(() => {
      rows = [notPaid];
      api.routes.markJobPaid = () => good({ close: { result: "done" } });
    });

    it("Given a card, then one press is the answer: the business has that money", async () => {
      const page = await open(JobsList);
      await page.press("Mark paid");
      expect(page.parts("BottomSheet")[0]).toMatchObject({ title: "How did Grace pay $102.84?" });
      await page.press("Card");
      expect(sent()).toEqual([
        expect.objectContaining({ amountCents: 9500, paymentMethod: "card", paidTo: "business" }),
      ]);
      expect(page.parts("BottomSheet")).toEqual([]);
    });

    it("Given cash, then it asks who has it before anything is sent, and Back changes the answer", async () => {
      const page = await open(JobsList);
      await page.press("Mark paid");
      await page.press("Cash");
      expect(page.words()).toContain("Who has the money?");
      expect(sent()).toEqual([]);
      await page.press("Back");
      await page.press("Cash");
      await page.press("Dani has it");
      expect(sent()).toEqual([expect.objectContaining({ paymentMethod: "cash", paidTo: "tech" })]);
    });

    it("Given a try that failed, then the next answer asks again who has the money", async () => {
      api.routes.markJobPaid = () => bad("service_unavailable");
      const page = await open(JobsList);
      await page.press("Mark paid");
      await page.press("Cash");
      await page.press("The business has it");
      await page.press("Back");
      await page.press("Cash");
      expect(sent()).toHaveLength(1);
      expect(page.words()).toContain("Who has the money?");
    });

    it("Given another amount, then the price can be typed and is what is sent", async () => {
      const page = await open(JobsList);
      await page.press("Mark paid");
      await page.press("The amount was different");
      const [price] = page.parts("AmountInput") as [{ onChangeText: unknown }];
      (price.onChangeText as (text: string) => void)("$80");
      await settle();
      await page.press("Card");
      await page.press("Mark paid · $86.60");
      expect(sent()).toEqual([expect.objectContaining({ amountCents: 8000 })]);
    });

    it("Given no price yet, then the price is asked first", async () => {
      rows = [noPrice];
      const page = await open(JobsList);
      await page.press("Mark paid");
      expect(page.parts("AmountInput")).toHaveLength(1);
    });

    it("Given the parts cost more, then it asks once more; given no answer, it says so and can go again with the same key", async () => {
      api.routes.markJobPaid = ({ body }) =>
        body?.confirmPartsAboveAmount
          ? bad("service_unavailable")
          : bad("parts_above_amount_not_confirmed", 409);
      const page = await open(JobsList);
      await page.press("Mark paid");
      await page.press("Card");
      await page.press("Mark paid anyway");
      expect(sent().map((body) => body?.confirmPartsAboveAmount)).toEqual([false, true]);
      expect(page.words()).toContain(
        "We can't tell if this worked. Check your connection and try again.",
      );
      api.routes.markJobPaid = () => bad("service_unavailable");
      await page.press("Card");
      await page.press("Card");
      const keys = api
        .asked("markJobPaid")
        .map((one) => (one as { idempotencyKey?: string }).idempotencyKey);
      expect(keys.at(-1)).toBe(keys.at(-2));
    });
  });
});

describe("Jobs with nothing to show (B937)", () => {
  const card = async (props: Partial<Parameters<typeof ListState>[0]>) => {
    const run = { refetch: vi.fn(), clear: vi.fn() };
    const page = await open(() =>
      jsx(ListState, { state: "empty", filters: noFilters(), ...run, ...props }),
    );
    return { page, run, thing: page.parts("ThingCard")[0] };
  };

  it("Given no job at all, then a clipboard says how the first one starts, with New job; a tech sees no old jobs to bring in", async () => {
    const owner = await card({});
    expect(owner.thing).toMatchObject({
      thing: "jobs",
      title: "Your first job starts with a phone call",
    });
    expect(owner.page.canPress("New job")).toBe(true);
    expect(owner.page.rows().map(({ title }) => title)).toEqual(["Bring in old jobs"]);
    await leave();

    seen.businesses = { [A]: TECH };
    const tech = await card({});
    expect(tech.thing).toMatchObject({ title: "Your first job shows here" });
    expect(tech.page.rows()).toEqual([]);
  });

  it("Given a search nothing fits, then a torch, and Clear filters clears it", async () => {
    const { page, run, thing } = await card({ filters: { ...noFilters(), q: "zed" } });
    expect(thing).toMatchObject({ thing: "search", title: "No jobs match" });
    await page.press("Clear filters");
    expect(run.clear).toHaveBeenCalledOnce();
  });

  it.each([
    ["needs_you", "Nothing needs you right now"],
    ["unpaid", "Everyone has paid"],
  ] as const)("Given nothing under %s, then a cup of coffee: good news", async (quick, title) => {
    const { thing } = await card({ filters: { ...noFilters(), quick } });
    expect(thing).toMatchObject({ thing: "done", title });
  });

  it("Given the list didn't load, then it is on us; given no internet, then only a line; both can try again", async () => {
    const failed = await card({ state: "failed" });
    expect(failed.page.parts("NotLoaded")).toMatchObject([{ title: "The jobs" }]);
    await failed.page.press("Try again");
    expect(failed.run.refetch).toHaveBeenCalledOnce();
    await leave();

    const offline = await card({ state: "offline" });
    expect(offline.page.parts("NotLoaded")).toEqual([]);
    expect(offline.page.parts("ReadNote")).toMatchObject([{ body: "No internet" }]);
    await offline.page.press("Try again");
    expect(offline.run.refetch).toHaveBeenCalledOnce();
  });
});
