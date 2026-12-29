// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Jobs on the phone" (B948): the real Jobs list in the new look over
// a fake API. The list before it: jobs-screen.test.ts, jobs-not-paid.test.ts.
import type { JobsTableRow } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeRoutes, good, leave, open, seen, start } from "../../../test/screen.fake";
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
vi.mock("../brand", () => ({ Mascot: "Mascot" }));
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());
vi.mock("../tech-job", async () => vi.importActual<object>("../tech-job/routes"));
vi.mock("../not-paid", async () => (await import("../../../test/screen.fake")).notPaid());
vi.mock("../invoices", async () => (await import("../../../test/screen.fake")).invoices());

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const TODAY = "2026-12-22";
const OWNER = ["job.view_all", "job.close", "team.manage"];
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
beforeEach(async () => {
  await start("2026-12-22T20:10:00.000Z");
  seen.businesses = { [A]: OWNER };
  rows = [notPaid, noTech, arrived, done];
  fakeRoutes({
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

  it("Given a job with no tech, then its line is orange", async () => {
    const page = await open(JobsList);
    expect(rowOf(page, "Nina Patel")).toMatchObject({
      line: "Lock change, 3:00 PM, no tech yet",
      lineColor: "needsTech",
    });
  });

  it("Given jobs done today, when Show is pressed, then they show with what was paid", async () => {
    const page = await open(JobsList);
    expect(rowOf(page, "Tom Reed")).toBeUndefined();
    await page.press("Show jobs done today");
    expect(rowOf(page, "Tom Reed")).toMatchObject({ end: { top: "$140", under: "Done" } });
  });

  it("Given Not paid is pressed, then its pill and every title are red", async () => {
    rows = [{ ...notPaid, needsYou: null, day: TODAY }];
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
    expect(groups(page).map(([, color]) => color)).toEqual(["late"]);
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
});
