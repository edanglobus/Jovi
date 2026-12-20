// Spec: agent-os/specs/2026-12-19-0335-job-percent-screens (B187), "Phone: Tech share sheet".
// Design S.5 (owner-job-tech-share-sheet, Figma 208:8595). The sheet is thin; what it shows and
// sends is decided in tech-share.ts (plain TS). Assumed door of that file:
//   startPick(preview): the pick the sheet opens on ({ kind: "default" } | { kind: "custom", percent })
//   stepPick(pick, 1 | -1): the stepper
//   techShareSheet(preview, pick): title, body, defaultChoice, customChoice, money, save
//   saveShare({ call, businessId, jobId, pick, followPercent, reload }): sends setJobPercent,
//     then reloads Owner job and the Jobs list when saved or closed
import type {
  ApiResult,
  CallInput,
  JobPercent,
  JobPercentPreview,
  setJobPercent,
} from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { saveShare, startPick, stepPick, techShareSheet } from "./tech-share";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

/** Dani follows 35%; the job has no percent; $180 quoted, $20 parts; the API split at 40%. */
const preview = (parts: Partial<JobPercentPreview> = {}): JobPercentPreview => ({
  jobId: JOB,
  jobPercent: null,
  followPercent: 35,
  techName: "Dani",
  percent: 40,
  quotedPriceCents: 18000,
  partsCents: 2000,
  split: { netCents: 16000, techCutCents: 6400, businessKeepsCents: 9600 },
  ...parts,
});

type Answer = ApiResult<{ percent: JobPercent }>;

const saved = (jobPercent: number | null): Answer => ({
  ok: true,
  value: { percent: { businessId: BUSINESS, jobId: JOB, jobPercent } },
});
const failure = (code: string, status?: number): Answer => ({
  ok: false,
  error: { code, message: code },
  ...(status === undefined ? {} : { status }),
});

/** Stands in for api.call and the Owner job read: one answer, and keeps what was sent. */
function setup(answer: Answer, followPercent = 35) {
  const sent: { routeId: string; input: CallInput<typeof setJobPercent> }[] = [];
  let reloads = 0;
  const save = (pick: Parameters<typeof saveShare>[0]["pick"]) =>
    saveShare({
      call: async (route, input) => {
        sent.push({ routeId: route.id, input });
        return answer;
      },
      businessId: BUSINESS,
      jobId: JOB,
      pick,
      followPercent,
      reload: async () => {
        reloads += 1;
      },
    });
  return { save, sent, reloads: () => reloads };
}

describe("Tech share sheet", () => {
  it('Given Owner job, when the owner taps the Tech share row, then the sheet opens with "Tech share for this job" and "Changes this job only. Closed jobs keep the split they closed with."', () => {
    const sheet = techShareSheet(preview(), startPick(preview()));

    expect(sheet.title).toBe("Tech share for this job");
    expect(sheet.body).toBe("Changes this job only. Closed jobs keep the split they closed with.");
  });

  it("Given a job with no percent and tech Dani at 35%, when the sheet opens, then Business default is picked and reads `35% for Dani`", () => {
    const pick = startPick(preview());

    const sheet = techShareSheet(preview({ percent: 35 }), pick);

    expect(pick).toEqual({ kind: "default" });
    expect(sheet.defaultChoice).toMatchObject({
      label: "Business default",
      detail: "35% for Dani",
      picked: true,
    });
    expect(sheet.customChoice).toMatchObject({ label: "Custom for this job", picked: false });
  });

  it('Given a job with no tech, when the sheet opens, then Business default reads `35%` and the money line says "Tech gets"', () => {
    const noTech = preview({ techName: null, percent: 35 });

    const sheet = techShareSheet(noTech, startPick(noTech));

    expect(sheet.defaultChoice.detail).toBe("35%");
    expect(sheet.money?.lines[1]?.label).toBe("Tech gets 35%");
  });

  it("Given a job at 40%, when the sheet opens, then Custom for this job is picked at 40%", () => {
    const atForty = preview({ jobPercent: 40 });

    const pick = startPick(atForty);
    const sheet = techShareSheet(atForty, pick);

    expect(pick).toEqual({ kind: "custom", percent: 40 });
    expect(sheet.customChoice).toMatchObject({ picked: true, percent: 40 });
    expect(sheet.defaultChoice.picked).toBe(false);
  });

  it("Given Custom at 40%, when the owner taps + or -, then it moves by one and stops at 0 and 100", () => {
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

  it("Given a pick, when the preview answers, then the money card shows `Job $180 less $20 parts` $160.00, `Dani gets 40%` $64.00 and `Business keeps` $96.00 from the API", () => {
    const sheet = techShareSheet(preview(), { kind: "custom", percent: 40 });

    expect(sheet.money?.lines).toEqual([
      { label: "Job $180 less $20 parts", amount: "$160.00" },
      { label: "Dani gets 40%", amount: "$64.00" },
      { label: "Business keeps", amount: "$96.00" },
    ]);
  });

  it("Given no parts, when the money card shows, then the first line reads `Job $180`; with no quoted price there is no money card", () => {
    const noParts = preview({
      partsCents: 0,
      split: { netCents: 18000, techCutCents: 7200, businessKeepsCents: 10800 },
    });
    const noPrice = preview({ quotedPriceCents: null, split: null });

    const withoutParts = techShareSheet(noParts, { kind: "custom", percent: 40 });
    const withoutPrice = techShareSheet(noPrice, { kind: "custom", percent: 40 });

    expect(withoutParts.money?.lines[0]).toEqual({ label: "Job $180", amount: "$180.00" });
    expect(withoutPrice.money).toBeNull();
  });

  it("Given the pick equals the saved value, when the sheet shows, then Save share is off", () => {
    const atForty = preview({ jobPercent: 40 });

    const same = techShareSheet(atForty, { kind: "custom", percent: 40 });
    const sameDefault = techShareSheet(preview(), { kind: "default" });
    const changed = techShareSheet(atForty, { kind: "custom", percent: 41 });

    expect(same.save).toEqual({ label: "Save share", on: false });
    expect(sameDefault.save.on).toBe(false);
    expect(changed.save.on).toBe(true);
  });

  it("Given Custom at 40%, when the owner taps Save share, then setJobPercent is sent with jobPercent 40, the sheet closes and the row reads `40% · this job only`", async () => {
    const { save, sent, reloads } = setup(saved(40));

    const outcome = await save({ kind: "custom", percent: 40 });

    expect(sent).toEqual([
      {
        routeId: "setJobPercent",
        input: { params: { jobId: JOB }, body: { businessId: BUSINESS, jobPercent: 40 } },
      },
    ]);
    expect(outcome).toMatchObject({ kind: "saved", closes: true, row: "40% · this job only" });
    expect(reloads()).toBe(1);
  });

  it("Given a job at 40%, when the owner picks Business default and saves, then setJobPercent is sent with jobPercent null", async () => {
    const { save, sent } = setup(saved(null));

    const outcome = await save({ kind: "default" });

    expect(sent.map((one) => one.input.body)).toEqual([{ businessId: BUSINESS, jobPercent: null }]);
    expect(outcome).toMatchObject({ kind: "saved", closes: true, row: "35% · default" });
  });

  it("Given the owner saves Default in the Tech share sheet with a follow percent of 30, when the save answers, then the new row reads `30% · default`", async () => {
    const { save } = setup(saved(null), 30);

    const outcome = await save({ kind: "default" });

    expect(outcome).toMatchObject({ kind: "saved", closes: true, row: "30% · default" });
  });

  it("Given the job closed meanwhile, when Save share answers 409, then it says the job is closed, the reads reload and the owner goes back to the Jobs list", async () => {
    const { save, reloads } = setup(failure("illegal_status_change", 409));

    const outcome = await save({ kind: "custom", percent: 40 });

    expect(outcome).toMatchObject({ kind: "closed", closes: true, leaves: true });
    expect("text" in outcome ? outcome.text : "").toMatch(/closed/i);
    expect(reloads()).toBe(1);
  });

  it("Given no connection, when the owner saves, then the pick stays and the sheet says to try again", async () => {
    const { save, reloads } = setup(failure("service_unavailable"));

    const outcome = await save({ kind: "custom", percent: 40 });

    expect(outcome).toMatchObject({
      kind: "offline",
      closes: false,
      pick: { kind: "custom", percent: 40 },
    });
    expect("text" in outcome ? outcome.text : "").toMatch(/try again/i);
    expect(reloads()).toBe(0);
  });
});
