// Spec: agent-os/specs/2026-12-21-0230-job-type-tech-share-phone (B299), acceptance.md.
// Design 252:9257 (Job types) and 252:9341 (Tech share sheet). The screen and sheet are thin;
// what they show and send is decided in job-types.ts (plain TS). Assumed door of that file:
//   readJobTypes({ call, businessId }): asks listJobTypePercents and listJobTypes -> JobTypesLoad
//   jobTypesView(load): loading | error | offline | empty | list { title, rows: { jobTypeId, name, line } }
//   readShareSheet({ call, businessId }): asks listMembers and getBusinessSplit
//     -> { members: TeamMember[] | null, businessDefault: number | null } (null: that read failed)
//   startPick(techPercent), customPick(techPercent, businessDefault), stepPick(pick, 1 | -1)
//     picks: { kind: "own" } | { kind: "custom", percent }
//   jobTypeShareSheet({ techPercent, members, businessDefault }, pick): ownChoice, customChoice
// The sheet's title, its Save and what a save says are on the page since B582: job-type-sheet.test.ts.
import {
  type ApiResult,
  DEFAULT_TECH_PERCENT,
  type JobType,
  type JobTypePercent,
  type TeamMember,
} from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  customPick,
  jobTypeShareSheet,
  jobTypesView,
  readJobTypes,
  readShareSheet,
  startPick,
  stepPick,
} from "./job-types";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const AC = "0193b6a0-7c00-7000-8000-0000000000a1";
const WATER = "0193b6a0-7c00-7000-8000-0000000000a2";

const percents: JobTypePercent[] = [
  { jobTypeId: AC, name: "AC service call", techPercent: null },
  { jobTypeId: WATER, name: "Water heater repair", techPercent: 40 },
];

const jobType = (id: string, name: string, min: number | null, max: number | null): JobType => ({
  id,
  key: name.toLowerCase().replaceAll(" ", "_"),
  name,
  icon: "wrench",
  durationMinutes: 60,
  priceMinCents: min,
  priceMaxCents: max,
  fields: [],
});

const jobTypes: JobType[] = [
  jobType(AC, "AC service call", 15000, 25000),
  jobType(WATER, "Water heater repair", 18000, 110000),
];

let people = 0;
function nextUserId() {
  people += 1;
  return `0193b6a0-7c00-7000-8000-${String(people).padStart(12, "0")}`;
}

const member = (name: string | null, percentInUse: number, parts: Partial<TeamMember> = {}) =>
  ({
    userId: nextUserId(),
    name,
    phone: null,
    roleKey: "technician",
    roleName: "Technician",
    manages: false,
    takesJobs: true,
    active: true,
    techPercent: null,
    percentInUse,
    openJobs: 0,
    loginEmail: null,
    notes: null,
    ...parts,
  }) satisfies TeamMember;

const team: TeamMember[] = [
  member("Edan", 35, { roleKey: "owner", roleName: "Owner", manages: true, takesJobs: false }),
  member("Dani", 35),
  member("Mike", 35),
  member("Carlos", 40, { techPercent: 40 }),
];

type Answer = ApiResult<unknown>;
const ok = (value: unknown): Answer => ({ ok: true, value });
const failure = (code: string, status?: number): Answer => ({
  ok: false,
  error: { code, message: code },
  ...(status === undefined ? {} : { status }),
});

/** Stands in for api.call: answers by route id and keeps what was sent. */
function fakeCall(answers: Record<string, Answer>) {
  const sent: { routeId: string; input: unknown }[] = [];
  const call = async (route: { id: string }, input: unknown) => {
    sent.push({ routeId: route.id, input });
    return answers[route.id] ?? failure("internal_error", 500);
  };
  return { call: call as never, sent };
}

const listAnswers = (p = percents, types = jobTypes) => ({
  listJobTypePercents: ok({ percents: p }),
  listJobTypes: ok({ jobTypes: types }),
});

const loaded = (p = percents, types = jobTypes) =>
  ({ status: "loaded", percents: p, jobTypes: types }) as const;

const rowsOf = (view: ReturnType<typeof jobTypesView>) => ("rows" in view ? view.rows : []);

const sheetFor = (
  techPercent: number | null,
  members: TeamMember[] | null = team,
  businessDefault: number | null = 35,
) => ({ techPercent, members, businessDefault });

// The row moved to Business settings (B476): its tests are in business-page.test.ts.

describe("Job types screen", () => {
  it("Given the screen opens, then `GET /v1/job-types/percents` and `GET /v1/job-types` are asked with the screen's business id", async () => {
    const { call, sent } = fakeCall(listAnswers());

    await readJobTypes({ call, businessId: BUSINESS });

    expect(sent).toHaveLength(2);
    expect(sent).toEqual(
      expect.arrayContaining([
        { routeId: "listJobTypePercents", input: { query: { businessId: BUSINESS } } },
        { routeId: "listJobTypes", input: { query: { businessId: BUSINESS } } },
      ]),
    );
  });

  it('Given the reads answer, when the screen shows, then the title is "Job types" and the rows are the percents list\'s types in its order', async () => {
    const { call } = fakeCall(listAnswers(percents, [...jobTypes].reverse()));

    const view = jobTypesView(await readJobTypes({ call, businessId: BUSINESS }));

    expect(view).toMatchObject({ kind: "list", title: "Job types" });
    expect(rowsOf(view).map((row) => [row.jobTypeId, row.name])).toEqual([
      [AC, "AC service call"],
      [WATER, "Water heater repair"],
    ]);
  });

  it('Given "AC service call" with no percent, when its row shows, then it reads "AC service call" over `$150–$250 · tech\'s own share`', () => {
    const view = jobTypesView(loaded());

    expect(rowsOf(view)[0]).toMatchObject({
      name: "AC service call",
      line: "$150–$250 · tech's own share",
    });
  });

  it('Given "Water heater repair" at 40%, when its row shows, then it reads `$180–$1,100 · tech share 40%`', () => {
    const view = jobTypesView(loaded());

    expect(rowsOf(view)[1]?.line).toBe("$180–$1,100 · tech share 40%");
  });

  it("Given a type at 0%, when its row shows, then it reads `tech share 0%` (0 is a percent, only null is each tech's own)", () => {
    const view = jobTypesView(loaded([{ jobTypeId: AC, name: "AC service call", techPercent: 0 }]));

    expect(rowsOf(view)[0]?.line).toBe("$150–$250 · tech share 0%");
  });

  it("Given a type with no price range, or not in the job types answer, when its row shows, then the line under the name has only the share part", () => {
    const noRange = [jobType(AC, "AC service call", null, null)];

    const withoutRange = jobTypesView(loaded(percents, noRange));

    expect(rowsOf(withoutRange).map((row) => row.line)).toEqual([
      "tech's own share",
      "tech share 40%",
    ]);
  });

  // Spec: agent-os/specs/2026-12-26-1635-phone-job-types-edit (B582), "The list".
  it('Given prices of $150 and $250, then "$150–$250"; only a lowest, "From $120"; only a highest, "Up to $250"; both $120, "$120"; none, only the share part', () => {
    const lineFor = (min: number | null, max: number | null) =>
      rowsOf(jobTypesView(loaded(percents, [jobType(AC, "AC service call", min, max)])))[0]?.line;

    const lines = [
      lineFor(15_000, 25_000),
      lineFor(12_000, null),
      lineFor(null, 25_000),
      lineFor(12_000, 12_000),
      lineFor(null, null),
    ];

    expect(lines).toEqual([
      "$150–$250 · tech's own share",
      "From $120 · tech's own share",
      "Up to $250 · tech's own share",
      "$120 · tech's own share",
      "tech's own share",
    ]);
  });

  it("Given the reads are loading, fail, or the phone is offline, when the screen shows, then the loading, error with retry, or offline state card shows, and retry asks both reads again", async () => {
    const failed = fakeCall({ ...listAnswers(), listJobTypes: failure("internal_error", 500) });
    const offline = fakeCall({
      ...listAnswers(),
      listJobTypePercents: failure("service_unavailable"),
    });

    const loading = jobTypesView({ status: "loading" });
    const error = jobTypesView(await readJobTypes({ call: failed.call, businessId: BUSINESS }));
    const away = jobTypesView(await readJobTypes({ call: offline.call, businessId: BUSINESS }));
    await readJobTypes({ call: failed.call, businessId: BUSINESS });

    expect(loading).toMatchObject({ kind: "loading" });
    expect(error).toMatchObject({ kind: "error", action: expect.stringMatching(/try again/i) });
    expect(away).toMatchObject({ kind: "offline" });
    expect(failed.sent.map((one) => one.routeId).sort()).toEqual([
      "listJobTypePercents",
      "listJobTypePercents",
      "listJobTypes",
      "listJobTypes",
    ]);
  });

  it('Given no live job types, when the screen shows, then the empty state "No job types yet" shows', () => {
    const view = jobTypesView(loaded([], []));

    expect(view).toMatchObject({ kind: "empty", title: "No job types yet" });
  });
});

describe("Tech share sheet", () => {
  it("Given the sheet opens, then `GET /v1/members` and `GET /v1/businesses/{businessId}/split` are asked with the business id", async () => {
    const { call, sent } = fakeCall({
      listMembers: ok({ members: team }),
      getBusinessSplit: ok({ split: { businessId: BUSINESS, defaultTechPercent: 35 } }),
    });

    const read = await readShareSheet({ call, businessId: BUSINESS });

    expect(sent).toEqual(
      expect.arrayContaining([
        { routeId: "listMembers", input: { query: { businessId: BUSINESS } } },
        { routeId: "getBusinessSplit", input: { params: { businessId: BUSINESS } } },
      ]),
    );
    expect(sent).toHaveLength(2);
    expect(read).toEqual({ members: team, businessDefault: 35 });
  });

  it('Given "AC service call" (no percent), when the sheet opens, then "Each tech\'s own share" is picked and reads `Dani 35% · Mike 35% · Carlos 40%`', () => {
    const pick = startPick(null);

    const sheet = jobTypeShareSheet(sheetFor(null), pick);

    expect(pick).toEqual({ kind: "own" });
    expect(sheet.ownChoice).toEqual({
      label: "Each tech's own share",
      detail: "Dani 35% · Mike 35% · Carlos 40%",
      picked: true,
    });
    expect(sheet.customChoice.picked).toBe(false);
  });

  it("Given members that are disabled or don't take jobs, when the detail shows, then they are left out", () => {
    const members = [
      ...team,
      member("Sam", 30, { active: false }),
      member("Office", 35, { takesJobs: false }),
    ];

    const sheet = jobTypeShareSheet(sheetFor(null, members), startPick(null));

    expect(sheet.ownChoice.detail).toBe("Dani 35% · Mike 35% · Carlos 40%");
  });

  // Spec: agent-os/specs/2026-12-26-1505-owner-no-split-rest (B710)
  describe("an owner who takes jobs has no share", () => {
    const olive = () => member("Olive", 35, { roleKey: "owner", roleName: "Owner", manages: true });
    const ownShare = (members: TeamMember[]) =>
      jobTypeShareSheet(sheetFor(null, members), startPick(null)).ownChoice;

    it('Given Olive at 35% and Dani at 35%, when a job type\'s share sheet opens, then "Each tech\'s own share" reads "Dani 35%"', () => {
      const choice = ownShare([olive(), member("Dani", 35)]);

      expect(choice).toMatchObject({ label: "Each tech's own share", detail: "Dani 35%" });
    });

    it('Given four techs and Olive, then three names and "+1 more"', () => {
      const techs = [...team.slice(1), member("Lee", 30)];

      const { detail } = ownShare([olive(), ...techs]);

      expect(detail).toBe("Dani 35% · Mike 35% · Carlos 40% · +1 more");
    });

    it('Given Olive alone, then it reads "No techs yet"', () => {
      const { detail } = ownShare([olive()]);

      expect(detail).toBe("No techs yet");
    });
  });

  it("Given 5 active techs, when the detail shows, then it names the first 3 and ends with `+2 more`", () => {
    const members = [...team, member("Lee", 30), member("Ana", 45)];

    const sheet = jobTypeShareSheet(sheetFor(null, members), startPick(null));

    expect(sheet.ownChoice.detail).toBe("Dani 35% · Mike 35% · Carlos 40% · +2 more");
  });

  it('Given no active techs, when the detail shows, then it reads "No techs yet"', () => {
    const members = [team[0] as TeamMember, member("Sam", 30, { active: false })];

    const sheet = jobTypeShareSheet(sheetFor(null, members), startPick(null));

    expect(sheet.ownChoice.detail).toBe("No techs yet");
  });

  it('Given the members read fails, when the sheet shows, then "Each tech\'s own share" has no detail and the sheet still works', async () => {
    const { call } = fakeCall({
      listMembers: failure("internal_error", 500),
      getBusinessSplit: ok({ split: { businessId: BUSINESS, defaultTechPercent: 35 } }),
    });

    const read = await readShareSheet({ call, businessId: BUSINESS });
    const sheet = jobTypeShareSheet({ techPercent: null, ...read }, customPick(null, 35));

    expect(read.members).toBeNull();
    expect(sheet.ownChoice).toMatchObject({ label: "Each tech's own share", detail: null });
    expect(sheet.customChoice).toMatchObject({ picked: true, percent: 35 });
  });

  it('Given "Water heater repair" (40%), when the sheet opens, then "Custom for this job type" is picked with `40%` and the hint "Whole percents, 0 to 100"', () => {
    const pick = startPick(40);

    const sheet = jobTypeShareSheet(sheetFor(40), pick);

    expect(pick).toEqual({ kind: "custom", percent: 40 });
    expect(sheet.customChoice).toMatchObject({
      label: "Custom for this job type",
      hint: "Whole percents, 0 to 100",
      picked: true,
      percent: 40,
    });
    expect(sheet.ownChoice.picked).toBe(false);
  });

  it("Given a type with no percent and a business default of 35, when Custom is picked, then the stepper starts at 35; the split read failed: at `DEFAULT_TECH_PERCENT`", async () => {
    const { call } = fakeCall({
      listMembers: ok({ members: team }),
      getBusinessSplit: failure("internal_error", 500),
    });

    const read = await readShareSheet({ call, businessId: BUSINESS });
    const fromDefault = customPick(null, 30);
    const noSplit = customPick(null, read.businessDefault);
    const saved = customPick(40, 30);

    expect(read.businessDefault).toBeNull();
    expect(fromDefault).toEqual({ kind: "custom", percent: 30 });
    expect(noSplit).toEqual({ kind: "custom", percent: DEFAULT_TECH_PERCENT });
    expect(saved).toEqual({ kind: "custom", percent: 40 });
  });

  it("Given Custom at 40, when + is pressed, then 41; when − is pressed, then 39; at 100 + stays 100; at 0 − stays 0", () => {
    const up = stepPick({ kind: "custom", percent: 40 }, 1);
    const down = stepPick({ kind: "custom", percent: 40 }, -1);
    const top = stepPick({ kind: "custom", percent: 100 }, 1);
    const bottom = stepPick({ kind: "custom", percent: 0 }, -1);

    expect([up, down, top, bottom]).toEqual([
      { kind: "custom", percent: 41 },
      { kind: "custom", percent: 39 },
      { kind: "custom", percent: 100 },
      { kind: "custom", percent: 0 },
    ]);
  });
});
