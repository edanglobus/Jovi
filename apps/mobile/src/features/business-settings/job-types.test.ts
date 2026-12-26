// Spec: agent-os/specs/2026-12-21-0230-job-type-tech-share-phone (B299), acceptance.md.
// Design 252:9257 (Job types) and 252:9341 (Tech share sheet). The screen and sheet are thin;
// what they show and send is decided in job-types.ts (plain TS). Assumed door of that file:
//   readJobTypes({ call, businessId }): asks listJobTypePercents and listJobTypes -> JobTypesLoad
//   jobTypesView(load): loading | error | offline | empty | list { title, rows: { jobTypeId, name, line } }
//   readShareSheet({ call, businessId }): asks listMembers and getBusinessSplit
//     -> { members: TeamMember[] | null, businessDefault: number | null } (null: that read failed)
//   startPick(techPercent), customPick(techPercent, businessDefault), stepPick(pick, 1 | -1)
//     picks: { kind: "own" } | { kind: "custom", percent }
//   jobTypeShareSheet({ techPercent, members, businessDefault }, pick): title, body, ownChoice,
//     customChoice, save
//   saveJobTypeShare({ call, businessId, jobTypeId, pick, reload }): sends setJobTypePercent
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
  saveJobTypeShare,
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

function saveSetup(answer: Answer, jobTypeId = AC) {
  const { call, sent } = fakeCall({ setJobTypePercent: answer });
  let reloads = 0;
  const save = (pick: Parameters<typeof saveJobTypeShare>[0]["pick"]) =>
    saveJobTypeShare({
      call,
      businessId: BUSINESS,
      jobTypeId,
      pick,
      reload: async () => {
        reloads += 1;
      },
    });
  return { save, sent, reloads: () => reloads };
}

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
  it('Given a row, when it is pressed, then the sheet opens with "Tech share for this job type" and "New jobs of this type use it, unless a job has its own. Closed jobs keep their split."', () => {
    const sheet = jobTypeShareSheet(sheetFor(null), startPick(null));

    expect(sheet.title).toBe("Tech share for this job type");
    expect(sheet.body).toBe(
      "New jobs of this type use it, unless a job has its own. Closed jobs keep their split.",
    );
  });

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
    expect(sheet.save.on).toBe(true);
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

  it("Given the pick equals the saved value, when the sheet shows, then Save share is off; a different pick turns it on", () => {
    const sameCustom = jobTypeShareSheet(sheetFor(40), { kind: "custom", percent: 40 });
    const sameOwn = jobTypeShareSheet(sheetFor(null), { kind: "own" });
    const zeroIsNotOwn = jobTypeShareSheet(sheetFor(0), { kind: "own" });
    const changed = jobTypeShareSheet(sheetFor(40), { kind: "custom", percent: 41 });

    expect(sameCustom.save).toEqual({ label: "Save share", on: false });
    expect(sameOwn.save.on).toBe(false);
    expect(zeroIsNotOwn.save.on).toBe(true);
    expect(changed.save.on).toBe(true);
  });
});

describe("Save", () => {
  it('Given "AC service call" with Custom 40, when Save share is pressed, then `PUT /v1/job-types/{jobTypeId}/percent` is sent once with the business id and `techPercent` 40', async () => {
    const { save, sent } = saveSetup(
      ok({ percent: { jobTypeId: AC, name: "AC service call", techPercent: 40 } }),
    );

    await save({ kind: "custom", percent: 40 });

    expect(sent).toEqual([
      {
        routeId: "setJobTypePercent",
        input: { params: { jobTypeId: AC }, body: { businessId: BUSINESS, techPercent: 40 } },
      },
    ]);
  });

  it('Given "Water heater repair" with "Each tech\'s own share" picked, when Save share is pressed, then `techPercent` null is sent', async () => {
    const { save, sent } = saveSetup(
      ok({ percent: { jobTypeId: WATER, name: "Water heater repair", techPercent: null } }),
      WATER,
    );

    await save({ kind: "own" });

    expect(sent.map((one) => one.input)).toEqual([
      { params: { jobTypeId: WATER }, body: { businessId: BUSINESS, techPercent: null } },
    ]);
  });

  it("Given the save answers 200, when it ends, then both list reads are asked again, the sheet closes and the row shows the new share", async () => {
    const { save, reloads } = saveSetup(
      ok({ percent: { jobTypeId: AC, name: "AC service call", techPercent: 40 } }),
    );

    const outcome = await save({ kind: "custom", percent: 40 });
    const after = jobTypesView(
      loaded([{ jobTypeId: AC, name: "AC service call", techPercent: 40 }]),
    );

    expect(reloads()).toBe(1);
    expect(outcome).toMatchObject({ kind: "saved", closes: true, row: "tech share 40%" });
    expect(rowsOf(after)[0]?.line).toBe("$150–$250 · tech share 40%");
  });

  it('Given the save answers 404, when it ends, then the list reads are asked again, the sheet closes and the screen shows "This job type changed. Pick it again."', async () => {
    const { save, reloads } = saveSetup(failure("not_found", 404));

    const outcome = await save({ kind: "custom", percent: 40 });

    expect(reloads()).toBe(1);
    expect(outcome).toEqual({
      kind: "changed",
      closes: true,
      text: "This job type changed. Pick it again.",
    });
  });

  it('Given the save answers 503 or the network fails, when it ends, then the sheet stays open with the pick and shows "You\'re offline. Your pick is kept: try again."', async () => {
    const down = saveSetup(failure("service_unavailable", 503));
    const noNetwork = saveSetup(failure("service_unavailable"));

    const outcomes = [
      await down.save({ kind: "custom", percent: 40 }),
      await noNetwork.save({ kind: "own" }),
    ];

    expect(outcomes).toEqual([
      {
        kind: "offline",
        closes: false,
        pick: { kind: "custom", percent: 40 },
        text: "You're offline. Your pick is kept: try again.",
      },
      {
        kind: "offline",
        closes: false,
        pick: { kind: "own" },
        text: "You're offline. Your pick is kept: try again.",
      },
    ]);
    expect(down.reloads() + noNetwork.reloads()).toBe(0);
  });

  it('Given the save answers 403 or another failure, when it ends, then the sheet stays open with the pick and shows "The share wasn\'t saved. Try again."', async () => {
    const forbidden = saveSetup(failure("forbidden", 403));
    const broken = saveSetup(failure("internal_error", 500));

    const outcomes = [
      await forbidden.save({ kind: "custom", percent: 40 }),
      await broken.save({ kind: "custom", percent: 40 }),
    ];

    for (const outcome of outcomes) {
      expect(outcome).toEqual({
        kind: "failed",
        closes: false,
        pick: { kind: "custom", percent: 40 },
        text: "The share wasn't saved. Try again.",
      });
    }
    expect(forbidden.reloads() + broken.reloads()).toBe(0);
  });
});
