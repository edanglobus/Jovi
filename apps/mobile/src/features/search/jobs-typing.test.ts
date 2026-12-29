// Spec: agent-os/specs/2026-12-26-2000-app-speed-part-2, "Typing in Jobs"
import type { JobsTableRow } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fakeRoutes,
  good,
  leave,
  open,
  type Page,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { en } from "../../i18n/en";
import { JobsList } from "./screens/JobsList";

vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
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
vi.mock("../invoices", async () => (await import("../../../test/screen.fake")).invoices());
vi.mock("../brand", () => ({ Mascot: "Mascot" }));
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());
// Its door also exports screens; the list needs only where a job opens.
// As a tag, so the test sees what each draw hands to the card.
vi.mock("./components/JobGroup", () => ({ JobGroup: "JobGroup" }));
vi.mock("../tech-job", async () => vi.importActual<object>("../tech-job/routes"));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const NOW = "2026-12-15T15:00:00.000Z";
const TODAY = "2026-12-15";
const OWNER = ["job.view_all", "team.manage"];
const TECH = ["job.accept", "job.update_status"];

const row = (n: number, customerName: string, parts: Partial<JobsTableRow> = {}): JobsTableRow => ({
  id: `0193b6a0-7c00-7000-8000-0000000001${n}`,
  businessId: A,
  number: 1000 + n,
  status: "accepted",
  urgent: false,
  jobType: { name: "Car lockout", icon: "car" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000d1",
  customerName,
  address: "12 Oak St",
  techId: "0193b6a0-7c00-7000-8000-0000000000d2",
  techName: "Tom",
  start: "2026-12-15T19:00:00.000Z",
  closedAt: null,
  amountCents: null,
  paymentMethod: null,
  unpaidInvoice: null,
  day: TODAY,
  quotedPriceCents: null,
  needsYou: null,
  lateSince: null,
  techPhone: null,
  ...parts,
});

const table = (items: JobsTableRow[], nextCursor: string | null = null) =>
  good({
    items,
    nextCursor,
    timeZone: "America/New_York",
    today: TODAY,
    // A page here is either all late jobs (the Needs you group) or all of today's.
    groups: items.length
      ? [{ day: items[0]?.needsYou ? null : TODAY, jobs: items.length, totalCents: 0 }]
      : [],
    totals: {
      jobs: 23,
      totalCents: 298_000,
      paidCents: 298_000,
      unpaidCents: 0,
      stillToDoCents: 0,
    },
    needsYouJobs: 0,
    allJobs: 23,
  });

const own = (items: JobsTableRow[]) => good({ items, nextCursor: null, totals: [] });

let api: ReturnType<typeof fakeRoutes>;

beforeEach(async () => {
  await start(NOW);
  seen.businesses = { [A]: OWNER };
  api = fakeRoutes({
    getBusinessTimeZone: () => good({ timeZone: "America/New_York" }),
    searchJobsTable: () => table([row(11, "Linda Park")]),
    searchJobs: () => own([row(11, "Linda Park")]),
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

/** What the first card got at the last draw. */
const card = (page: Page) => page.parts("JobGroup")[0] as Record<string, unknown>;

describe("typing in Jobs", () => {
  it.each([
    ["an owner's", OWNER],
    ["a tech's own", TECH],
  ])(
    "Given %s list, when a letter is typed, then each card gets the very same jobs and handlers, so none is drawn again",
    async (_, actions) => {
      seen.businesses = { [A]: actions };
      const page = await open(JobsList);
      const before = card(page);

      await page.type(en["search.placeholder"], "L");

      const after = card(page);
      expect(before.group).toBeDefined();
      expect(after).toEqual(before);
      for (const name of ["group", "onOpen", "onButton"]) expect(after[name]).toBe(before[name]);
    },
  );

  it("Given a letter was typed, when the new answer comes, then the cards get its jobs", async () => {
    const page = await open(JobsList);
    api.routes.searchJobsTable = () => table([row(12, "Leo Cruz")]);

    await page.type(en["search.placeholder"], "Leo");
    vi.advanceTimersByTime(1_000);
    await settle();

    expect(JSON.stringify(card(page).group)).toContain("Leo Cruz");
  });
});
