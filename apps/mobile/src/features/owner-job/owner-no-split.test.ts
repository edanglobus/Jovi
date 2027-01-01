// Spec: agent-os/specs/2026-12-26-1505-owner-no-split-rest (B710), "Phone: Owner job, Tech share" and
// Permissions. The preview answers 0% for an owner and for a tech set to 0%, so only the team tells them
// apart. The real page and its real share sheet.
import type { PermissionKey } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  leave,
  never,
  open,
  type Page,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { OwnerJobScreen } from "./screens/OwnerJobScreen";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => ({
  ...(await import("../../../test/screen.fake")).reactNative(),
  Alert: { alert: () => undefined },
}));
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../brand", () => ({ ThingCard: "ThingCard" }));
vi.mock("../estimates", () => ({ EstimateCard: "EstimateCard" }));
vi.mock("../invoices", () => ({ InvoiceCard: "InvoiceCard" }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a9";
const DANI = "0193b6a0-7c00-7000-8000-0000000000d1";
const OWNER: PermissionKey[] = ["job.view_all", "job.assign", "job.create", "team.manage"];
const NO_SPLIT = "No split, all of it goes to the business";
const SHEET = "Tech share for this job";

const member = (userId: string, name: string, roleKey: "owner" | "technician") => ({
  userId,
  name,
  phone: null,
  roleKey,
  roleName: roleKey === "owner" ? "Owner" : "Technician",
  manages: roleKey === "owner",
  takesJobs: true,
  active: true,
  techPercent: null,
  percentInUse: 35,
  openJobs: 1,
  loginEmail: null,
  notes: null,
});
const team = () =>
  good({ members: [member(OLIVE, "Olive", "owner"), member(DANI, "Dani", "technician")] });

const olive = { techId: OLIVE, techName: "Olive" };
const dani = { techId: DANI, techName: "Dani" };
const nobody = { techId: null, techName: null, openOffers: [] };

let api: ReturnType<typeof fakeRoutes>;

/** The job and its preview, as the API answers them from the next read. */
function give(
  holder: typeof olive | typeof nobody,
  share: { percent: number; jobPercent?: number | null; followPercent?: number },
) {
  const { percent, jobPercent = null, followPercent = 35 } = share;
  api.routes.getJobDetail = ({ query }) =>
    good({
      job: {
        id: JOB,
        businessId: query?.businessId,
        number: 1042,
        status: holder.techId === null ? "new" : "accepted",
        jobType: { name: "Lockout", icon: "lock" },
        scheduledAt: null,
        createdAt: "2026-12-26T14:00:00.000Z",
        quotedPriceCents: 13_000,
        customer: null,
        customFieldList: [],
        timeline: [],
        givenBack: null,
        jobPercent,
        ...holder,
      },
    });
  api.routes.previewJobPercent = () =>
    good({
      preview: {
        jobId: JOB,
        jobPercent,
        followPercent,
        techName: holder.techName,
        percent,
        quotedPriceCents: 13_000,
        partsCents: 0,
        split: null,
      },
    });
}

const openPage = (businessId = A) => open(() => OwnerJobScreen({ businessId, jobId: JOB }));
const readAgain = async () => {
  await (seen.client as { invalidateQueries(): Promise<void> }).invalidateQueries();
  await settle();
};
/** The Tech share row can be pressed. */
const opens = (page: Page) => page.canPress("Tech share");
const sheetShows = (page: Page) => page.text().includes(SHEET);

beforeEach(async () => {
  await start("2026-12-26T16:00:00.000Z");
  seen.businesses = { [A]: OWNER };
  api = fakeRoutes({
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    listMembers: team,
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("a job the owner has", () => {
  it.each([
    ["no percent", null],
    ["a saved percent of 40", 40],
  ])(
    'Given an open job Olive has with %s on the job, when Owner job shows, then Tech share reads "No split, all of it goes to the business" with no percent and doesn\'t open',
    async (_saved, jobPercent) => {
      give(olive, { percent: 0, jobPercent });

      const page = await openPage();

      expect(page.reads("Tech share", NO_SPLIT)).toBe(true);
      expect(page.text()).not.toContain("%");
      expect(opens(page)).toBe(false);
    },
  );

  it("Given that job goes to Dani, when it is read again, then his percent is back and the row opens", async () => {
    give(olive, { percent: 0 });
    const page = await openPage();
    const before = page.text();
    give(dani, { percent: 35 });

    await readAgain();
    const after = page.text();
    await page.press("Tech share");

    expect(before).toContain(NO_SPLIT);
    expect(after).toContain("Tech share | 35%, default");
    expect(after).not.toContain("No split");
    expect(sheetShows(page)).toBe(true);
  });

  it("Given the sheet is open and the job goes to Olive, when it is read again, then the sheet is gone, and stays shut when Dani gets it", async () => {
    give(dani, { percent: 35 });
    const page = await openPage();
    await page.press("Tech share");
    const opened = sheetShows(page);
    give(olive, { percent: 0 });
    await readAgain();
    const withOlive = [sheetShows(page), page.text().includes(NO_SPLIT)];
    give(dani, { percent: 35 });

    await readAgain();

    expect(opened).toBe(true);
    expect(withOlive).toEqual([false, true]);
    expect(page.reads("Tech share", "35%, default")).toBe(true);
    expect(sheetShows(page)).toBe(false);
  });
});

describe("the team read behind a 0%", () => {
  it("Given the preview says 0% and the team is still being read, then the row has no percent and doesn't open", async () => {
    api.routes.listMembers = never;
    give(olive, { percent: 0 });

    const page = await openPage();

    // The rest of the job doesn't wait for the team.
    expect(page.text()).toContain("$130.00");
    expect(page.text()).toContain("Tech share");
    expect(page.text()).not.toContain("%");
    expect(page.text()).not.toContain("No split");
    expect(opens(page)).toBe(false);
  });

  it("Given the preview says 0% and the team read fails, then the row is as today", async () => {
    api.routes.listMembers = () => bad("internal_error", 500);
    give(olive, { percent: 0 });

    const page = await openPage();

    expect(page.reads("Tech share", "35%, default")).toBe(true);
    expect(opens(page)).toBe(true);
  });

  it("Given a percent above 0, then the team is not asked and the row is as today", async () => {
    give(dani, { percent: 40, jobPercent: 40 });

    const page = await openPage();

    expect(api.asked("listMembers")).toEqual([]);
    expect(page.reads("Tech share", "40%, this job only")).toBe(true);
    expect(opens(page)).toBe(true);
  });

  it("Given a job with no tech, also at 0%, then the team is not asked and the row is as today", async () => {
    give(nobody, { percent: 0, jobPercent: 0 });

    const page = await openPage();

    expect(api.asked("listMembers")).toEqual([]);
    expect(page.reads("Tech share", "0%, this job only")).toBe(true);
    expect(opens(page)).toBe(true);
  });

  it("Given Dani at 0%, then his percent shows and the row opens", async () => {
    give(dani, { percent: 0, followPercent: 0 });

    const page = await openPage();

    expect(page.reads("Tech share", "0%, default")).toBe(true);
    expect(opens(page)).toBe(true);
  });
});

describe("permissions", () => {
  it("Given Olive owns business A and is a tech in B, when B's Owner job shows her, then the percent shows as any tech's", async () => {
    // Whoever looks manages B, so the page is B's.
    seen.businesses = { [B]: OWNER };
    api.routes.listMembers = ({ query }) =>
      good({ members: [member(OLIVE, "Olive", query?.businessId === A ? "owner" : "technician")] });
    give(olive, { percent: 0, jobPercent: 0 });

    const page = await openPage(B);

    expect(api.asked("listMembers").map(({ query }) => query?.businessId)).toEqual([B]);
    expect(page.reads("Tech share", "0%, this job only")).toBe(true);
    expect(opens(page)).toBe(true);
  });
});
