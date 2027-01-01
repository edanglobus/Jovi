// Spec: agent-os/specs/2026-12-26-0230-owner-no-split-words (B690), Web: the job's tech share, and
// Permissions. The whole page with its hooks; the API is a fake (test/jobs-page.fake.tsx). The
// preview answers 0% for an owner and for a tech set to 0%, so only the team tells them apart.
import type { JobsTableRow, TeamMember } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  B,
  button,
  CARLOS,
  DANI,
  detailsOf,
  failed,
  job,
  named,
  never,
  OWNER,
  ok,
  openButton,
  openFresh,
  page,
  press,
  readAgain,
  rowOf,
  section,
  sentTo,
  setUp,
  shown,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

beforeEach(setUp);
afterEach(tearDown);

const OLIVE = CARLOS;
const NO_SPLIT = "No split, all of it goes to the business";

const member = (userId: string, name: string, roleKey: "owner" | "technician"): TeamMember => ({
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
  ok({ members: [member(OLIVE, "Olive", "owner"), member(DANI, "Dani", "technician")] });

/** The preview's percent and the percent saved on the job, as the API would answer now. */
let percent = 0;
let jobPercent: number | null = null;

const oliveHas = { techId: OLIVE, techName: "Olive" };
const daniHas = { techId: DANI, techName: "Dani" };

/** Gives the job to someone: the table and the detail answer it from the next read. */
function give(row: JobsTableRow) {
  api.table = () => page([row]);
  api.answers.getJobDetail = detailsOf([row]);
}

async function openJob(row: JobsTableRow) {
  give(row);
  api.answers.previewJobPercent = ({ params }) =>
    ok({
      preview: {
        jobId: params?.jobId,
        jobPercent,
        followPercent: 35,
        techName: row.techName,
        percent,
        quotedPriceCents: 13_000,
        partsCents: 0,
        split: null,
      },
    });
  await openFresh(<JobsPage />);
  await press(openButton(rowOf(row.customerName as string)));
}

const money = () => words(section("Money"));
const change = () => named(section("Money") as HTMLElement, "Change");

beforeEach(() => {
  percent = 0;
  jobPercent = null;
  api.answers.listMembers = team;
});

describe("the owner's job", () => {
  it.each([
    ["no percent", null],
    ["a saved percent of 40", 40],
  ])(
    'Given an open job Olive has with %s on the job, when its panel shows, then Tech share reads "No split, all of it goes to the business" with no percent and no Change',
    async (_saved, saved) => {
      jobPercent = saved;

      await openJob(job(oliveHas));

      expect(money()).toContain(`Tech share ${NO_SPLIT}`);
      expect(money()).not.toContain("%");
      expect(change()).toBeUndefined();
    },
  );

  it("Given that job is given to Dani, when the panel reads again, then his percent and Change are back", async () => {
    const row = job(oliveHas);
    await openJob(row);
    const before = money();
    percent = 35;
    give({ ...row, ...daniHas });

    await readAgain();

    expect(before).toContain(NO_SPLIT);
    expect(money()).toContain("35%");
    expect(money()).not.toContain("No split");
    expect(change()).toBeDefined();
  });

  it("Given Change is open and the job goes to Olive, when the panel reads again, then the change card and Save share are gone", async () => {
    percent = 35;
    const row = job(daniHas);
    await openJob(row);
    await press(change());
    const opened = [shown().includes("Tech share for this job"), Boolean(button("Save share"))];
    percent = 0;
    give({ ...row, ...oliveHas });

    await readAgain();

    expect(opened).toEqual([true, true]);
    expect(shown()).not.toContain("Tech share for this job");
    expect(button("Save share")).toBeUndefined();
    expect(money()).toContain(NO_SPLIT);
  });

  it("Given the change card went with the split, when Dani has the job again, then it stays closed", async () => {
    percent = 35;
    const row = job(daniHas);
    await openJob(row);
    await press(change());
    percent = 0;
    give({ ...row, ...oliveHas });
    await readAgain();
    percent = 35;
    give(row);

    await readAgain();

    expect(money()).toContain("35%");
    expect(shown()).not.toContain("Tech share for this job");
    expect(change()).toBeDefined();
  });
});

describe("any other job", () => {
  it.each([
    ["a job of a tech at 0%", daniHas],
    ["a job with no tech", { techId: null, techName: null, status: "new" as const }],
  ])('Given %s, then Tech share reads "0%" with Change', async (_job, holder) => {
    await openJob(job(holder));

    expect(money()).toContain("0%");
    expect(money()).not.toContain("No split");
    expect(change()).toBeDefined();
  });

  it("Given the preview says 0% and the team is still being read, then no percent shows", async () => {
    api.answers.listMembers = never;

    await openJob(job(oliveHas));

    expect(money()).toContain("Tech share");
    expect(money()).not.toContain("%");
    expect(money()).not.toContain("No split");
    expect(change()).toBeUndefined();
  });

  it('Given the preview says 0% and the team read fails, then "0%" and Change show as today', async () => {
    api.answers.listMembers = () => failed("internal_error");

    await openJob(job(oliveHas));

    expect(money()).toContain("0%");
    expect(money()).not.toContain("No split");
    expect(change()).toBeDefined();
  });

  it("Given a percent above 0, then the team is not asked", async () => {
    percent = 35;

    await openJob(job(daniHas));

    expect(money()).toContain("35%");
    expect(sentTo("listMembers")).toEqual([]);
  });
});

describe("permissions", () => {
  it("Given the job panel without `team.manage`, then there is no tech share and the team is not asked", async () => {
    auth.businesses = { [A]: OWNER.filter((action) => action !== "team.manage") };

    await openJob(job(oliveHas));

    expect(shown()).not.toContain("Tech share");
    expect(shown()).not.toContain("No split");
    expect(sentTo("listMembers")).toEqual([]);
  });

  it("Given Olive owns business A and is a tech in B, when B's job panel shows her, then her percent shows as any tech's", async () => {
    // Whoever looks manages B, so the page is B's.
    auth.businesses = { [B]: OWNER };
    api.answers.listMembers = ({ query }) =>
      ok({
        members: [member(OLIVE, "Olive", query?.businessId === A ? "owner" : "technician")],
      });

    await openJob(job({ ...oliveHas, businessId: B }));

    expect(sentTo("listMembers").map(({ input }) => input.query?.businessId)).toEqual([B]);
    expect(money()).toContain("0%");
    expect(money()).not.toContain("No split");
    expect(change()).toBeDefined();
  });
});
