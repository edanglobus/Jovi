// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Choosing several jobs" (B943): the real page over a fake API.
import type { JobsTableRow } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, fakeRoutes, good, leave, open, seen, settle, start } from "../../../test/screen.fake";
import { ChooseButton } from "./components/ChooseButton";
import { ChooseJobsScreen } from "./screens/ChooseJobsScreen";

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

vi.mock("../who-takes-it", async () => ({
  ...(await vi.importActual<object>("../who-takes-it/routes")),
  ...(await vi.importActual<object>("../who-takes-it/components/GiveJobsSheet")),
}));
vi.mock("../cancel-job", async () => vi.importActual("../cancel-job/components/CancelJobsSheet"));
vi.mock("../owner-job", async () => vi.importActual<object>("../owner-job/routes"));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const CHRIS = "0193b6a0-7c00-7000-8000-0000000000d2";
const OWNER = ["job.create", "job.view_all", "job.assign", "job.cancel"];
const id = (n: number) => `0193b6a0-7c00-7000-8000-00000000010${n}`;
const row = (n: number, customerName: string, parts: Partial<JobsTableRow> = {}): JobsTableRow => ({
  id: id(n),
  businessId: A,
  number: 1040 + n,
  status: "new",
  urgent: false,
  jobType: { name: "Lock change", icon: "lock" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000d1",
  customerName,
  address: "12 Oak St",
  techId: null,
  techName: null,
  start: "2026-12-22T21:00:00.000Z",
  closedAt: null,
  amountCents: null,
  paymentMethod: null,
  unpaidInvoice: null,
  notPaid: null,
  day: "2026-12-22",
  quotedPriceCents: null,
  needsYou: null,
  lateSince: null,
  techPhone: null,
  ...parts,
});

let rows: JobsTableRow[];
let refused: string[];
let gone: string[];
let more: JobsTableRow[];
let canceled: unknown[];
let api: ReturnType<typeof fakeRoutes>;
beforeEach(async () => {
  await start("2026-12-22T20:10:00.000Z");
  seen.businesses = { [A]: OWNER };
  rows = [row(1, "Nina Patel"), row(2, "Eva Lind"), row(3, "Lucy Hale", { status: "arrived" })];
  refused = [];
  gone = [];
  more = [];
  canceled = [];
  api = fakeRoutes({
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    searchJobsTable: ({ body }) =>
      good({
        items: (body as { cursor?: string }).cursor ? more : rows,
        nextCursor: more.length > 0 && !(body as { cursor?: string }).cursor ? "next" : null,
        timeZone: "America/Chicago",
        today: "2026-12-22",
        groups: [{ day: "2026-12-22", jobs: rows.length, totalCents: 0 }],
        totals: {
          jobs: rows.length,
          totalCents: 0,
          paidCents: 0,
          unpaidCents: 0,
          stillToDoCents: 0,
        },
        needsYouJobs: 0,
        allJobs: 23,
      }),
    getFreeTechs: ({ params }) =>
      good({
        jobId: params?.jobId,
        timeZone: "America/Chicago",
        // One after the other.
        start: `2026-12-22T2${String(params?.jobId).slice(-1)}:00:00.000Z`,
        minutes: 60,
        techs: [
          {
            id: CHRIS,
            name: "Chris Lane",
            current: false,
            overlapMinutes: 0,
            freeFrom: null,
            freeUntil: null,
            jobsThatDay: 0,
            clashes: [],
          },
        ],
        job: { number: 1041, customerName: null, quotedPriceCents: null, offeredTo: 0 },
      }),
    getJobDetail: ({ params }) => good({ job: rows.find((one) => one.id === params?.jobId) }),
    assignJob: ({ params }) =>
      refused.includes(String(params?.jobId)) ? bad("internal") : good({}),
    cancelJob: ({ params, body }) => {
      if (refused.includes(String(params?.jobId))) return bad("conflict");
      if (gone.includes(String(params?.jobId))) return bad("illegal_status_change");
      canceled.push(body);
      return good({});
    },
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

type Opened = Awaited<ReturnType<typeof open>>;
const choose = async (page: Opened, title: string) => {
  const found = page.parts("JobRow").find((one) => one.title === title);
  if (!found) throw new Error(`no job "${title}"`);
  (found.onPress as () => void)();
  await settle();
};
const ticked = (page: Opened) =>
  page.parts("JobRow").flatMap(({ title, checked }) => (checked ? [title] : []));
const titleOf = (page: Opened) => page.parts("TabPage")[0]?.title;

/** Time and Cancel jobs are two small ones beside Give (B1041). */
const tile = (page: Awaited<ReturnType<typeof open>>, name: string) =>
  page.parts("ActionTile").find(({ label }) => label === name);

describe("Choosing several jobs", () => {
  it("Given the page, then it asks for open jobs only, and with none chosen nothing can be pressed", async () => {
    const page = await open(ChooseJobsScreen);

    expect(api.asked("searchJobsTable")[0]?.body).toMatchObject({
      statuses: ["new", "offered", "accepted", "on_the_way", "arrived"],
    });
    expect(titleOf(page)).toBe("Choose jobs");
    expect(page.text()).toContain("Press a job to choose it.");
    expect(page.button("Give jobs")?.disabled).toBe(true);
    expect(tile(page, "Cancel jobs")?.disabled).toBe(true);
  });

  it("Given two chosen, then they are given to one tech with one press, and the page says so", async () => {
    const page = await open(ChooseJobsScreen);
    await choose(page, "Nina Patel");
    await choose(page, "Eva Lind");
    expect(titleOf(page)).toBe("2 chosen");

    await page.press("Give 2 jobs");
    expect(page.text()).toContain("Free for both");
    await page.press("Give both to Chris");

    expect(api.asked("assignJob").map(({ params }) => params?.jobId)).toEqual([id(1), id(2)]);
    expect(page.text()).toContain("Chris has the 2 jobs");
    expect(ticked(page)).toEqual([]);
  });

  it("Given one that didn't go, then only that one is still chosen", async () => {
    refused = [id(2)];
    const page = await open(ChooseJobsScreen);
    await choose(page, "Nina Patel");
    await choose(page, "Eva Lind");
    await page.press("Give 2 jobs");
    await page.press("Give both to Chris");

    expect(page.text()).toContain("Not given yet: Eva Lind. Try again.");
    expect(ticked(page)).toEqual(["Eva Lind"]);
  });

  it("Given a job with no customer has started, then the line has its whole type", async () => {
    rows = [{ ...row(1, ""), customerName: null, status: "arrived" }];
    const page = await open(ChooseJobsScreen);
    await choose(page, "Lock change");
    expect(page.text()).toContain("Lock change has started, so it can't move with the others.");
  });

  it("Given a job that has started is chosen, then Give is gray and one line says why", async () => {
    const page = await open(ChooseJobsScreen);
    await choose(page, "Nina Patel");
    await choose(page, "Lucy Hale");
    expect(page.button("Give 2 jobs")?.disabled).toBe(true);
    expect(page.text()).toContain("Lucy's job has started, so it can't move with the others.");
    expect(tile(page, "Cancel jobs")?.disabled).toBe(false);
  });

  it("Given Choose all, then every job on the list is chosen, and Clear lets go of them", async () => {
    const page = await open(ChooseJobsScreen);
    await page.press("Choose all");
    expect(titleOf(page)).toBe("3 chosen");
    await page.press("Clear");
    expect(ticked(page)).toEqual([]);
  });

  it("Given Cancel jobs, then it asks first, and one that was refused stays in the sheet", async () => {
    refused = [id(2)];
    const page = await open(ChooseJobsScreen);
    await choose(page, "Nina Patel");
    await choose(page, "Eva Lind");
    await page.press("Cancel jobs");
    expect(canceled).toEqual([]);

    await page.press("Cancel 2 jobs");
    expect(canceled).toHaveLength(1);
    expect(page.text()).toContain("Not canceled yet: Eva Lind.");

    refused = [];
    await page.press("Cancel 1 job");
    expect(page.text()).toContain("1 job canceled");
  });

  it("Given a job somebody else canceled meanwhile, then it says so and is not asked again", async () => {
    gone = [id(2)];
    const page = await open(ChooseJobsScreen);
    await choose(page, "Nina Patel");
    await choose(page, "Eva Lind");
    await page.press("Cancel jobs");
    await page.press("Cancel 2 jobs");
    expect(page.text()).toContain("1 job canceled. Closed or canceled already: Eva Lind.");
    expect(ticked(page)).toEqual([]);
  });

  it("Given more open jobs than one page, when Choose all is pressed, then the rest are read and chosen too", async () => {
    more = [row(4, "Alice Wong"), row(5, "Tom Reed")];
    const page = await open(ChooseJobsScreen);
    await page.press("Choose all");
    await settle();
    expect(titleOf(page)).toBe("5 chosen");
    expect(page.canPress("Clear")).toBe(true);
  });

  it("Given no open jobs, then the page says so and leads back, with no bar", async () => {
    rows = [];
    const page = await open(ChooseJobsScreen);
    expect(page.text()).toContain("No open jobs");
    expect(page.canPress("Back to Jobs")).toBe(true);
    expect(page.button("Give jobs")).toBeUndefined();
  });

  it("Given one chosen, then Time opens its page; with two it is gray", async () => {
    const page = await open(ChooseJobsScreen);
    await choose(page, "Nina Patel");
    expect(tile(page, "Time")?.disabled).toBe(false);
    await choose(page, "Eva Lind");
    expect(tile(page, "Time")?.disabled).toBe(true);
  });
});

describe("Choose on Jobs", () => {
  it("Given someone who may not give or cancel jobs, then there is no Choose", async () => {
    const props = { onOpen: vi.fn() };
    expect((await open(() => ChooseButton(props))).text()).toContain("Choose");
    await leave();
    seen.businesses = { [A]: ["job.view_all"] };
    expect((await open(() => ChooseButton(props))).text()).not.toContain("Choose");
  });
});
