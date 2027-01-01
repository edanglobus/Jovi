// Spec: agent-os/specs/2026-12-20-2250-owner-job-edit (B273), "Web Edit job drawer" and
// "Permissions". What the edit shows and sends is decided in edit.ts (plain TS). Assumed door:
//   canEditJob(status, permissions): Edit job shows (display only; the API checks every call)
//   startEdit(job): the draft { jobTypeId, scheduledAt, durationMinutes } from the saved job;
//     durationMinutes null means "follows the job type" (untouched after a type change)
//   withJobType(draft, jobTypeId) / withLength(draft, minutes) / withStart(draft, scheduledAt)
//   editBody(draft): only what differs from the job as the form opened, or null when nothing does
//   problemField(path): where a 400 message shows ("jobType" | "startTime" | "length" | null)
//   editLengthChips(draft, job, jobTypes): New job's chips for the shown length
import type { JobDetail, JobType } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  canEditJob,
  editBody,
  editHead,
  editLengthChips,
  messageLine,
  problemField,
  startEdit,
  withField,
  withJobType,
  withLength,
  withStart,
} from "./edit";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const AC = "0193b6a0-7c00-7000-8000-0000000000e1";
const LOCKOUT = "0193b6a0-7c00-7000-8000-0000000000e2";
// 4:30 PM and 5:00 PM in Chicago on Sunday 2026-12-20.
const HALF_PAST_FOUR = "2026-12-20T22:30:00.000Z";
const FIVE_PM = "2026-12-20T23:00:00.000Z";

const jobType = (id: string, name: string, durationMinutes: number): JobType => ({
  id,
  key: name.toLowerCase().replace(/ /g, "_"),
  name,
  icon: "key",
  durationMinutes,
  priceMinCents: null,
  priceMaxCents: null,
  fields: [],
});
const jobTypes = [jobType(AC, "AC service call", 90), jobType(LOCKOUT, "Lockout", 30)];

const job = (parts: Partial<JobDetail> = {}): JobDetail => ({
  id: JOB,
  number: 1047,
  businessId: BUSINESS,
  status: "accepted",
  urgent: false,
  scheduledAt: HALF_PAST_FOUR,
  createdAt: "2026-12-20T14:00:00.000Z",
  leadSource: null,
  jobTypeId: AC,
  durationMinutes: 90,
  jobType: {
    name: "AC service call",
    icon: "fan",
    priceMinCents: null,
    priceMaxCents: null,
    durationMinutes: 90,
  },
  techId: DANI,
  techName: "Dani",
  quotedPriceCents: null,
  jobPercent: null,
  customer: null,
  timeline: [],
  openOffers: [],
  declinedTechIds: [],
  customFieldList: [],
  givenBack: null,
  ...parts,
});

const OWNER = ["job.view_all", "job.create"];

describe("Web Edit job: who sees it", () => {
  it("Given an open job (new, offered, accepted, on the way, arrived) and an owner with `job.create`, when the job drawer shows, then its footer has Edit job", () => {
    const statuses = ["new", "offered", "accepted", "on_the_way", "arrived"] as const;

    const shown = statuses.map((status) => canEditJob(status, OWNER));

    expect(shown).toEqual([true, true, true, true, true]);
  });

  it("Given a done or canceled job, when the job drawer shows, then there is no Edit job", () => {
    const shown = (["done", "canceled"] as const).map((status) => canEditJob(status, OWNER));

    expect(shown).toEqual([false, false]);
  });

  it("Given a signed-in user without `job.create` in the job's business, when the job drawer shows, then there is no Edit job (display only; the API checks every call)", () => {
    const shown = canEditJob("accepted", ["job.view_all"]);

    expect(shown).toBe(false);
  });
});

describe("Web Edit job: what is sent", () => {
  it("Given the owner picks job type Lockout (30 min), when the Job card shows, then Length goes to that type's length (Other, 30 min)", () => {
    const draft = withJobType(startEdit(job()), LOCKOUT);

    const chips = editLengthChips(draft, job(), jobTypes);

    expect(chips.filter((chip) => chip.selected).map((chip) => chip.label)).toEqual([
      "Other, 30 min",
    ]);
  });

  it("Given the owner picks Lockout and does not touch Length, when they click Save changes, then editJob is sent with `jobTypeId` (Lockout), `customFields` {} and no `durationMinutes`", () => {
    const draft = withJobType(startEdit(job()), LOCKOUT);

    const body = editBody(draft, []);

    expect(body).toEqual({ businessId: BUSINESS, jobTypeId: LOCKOUT, customFields: {} });
  });

  it("Given the owner picks Lockout then clicks 2 h, when they click Save changes, then editJob is sent with `jobTypeId`, `customFields` {} and `durationMinutes` 120", () => {
    const draft = withLength(withJobType(startEdit(job()), LOCKOUT), 120);

    const body = editBody(draft, []);

    expect(body).toEqual({
      businessId: BUSINESS,
      jobTypeId: LOCKOUT,
      customFields: {},
      durationMinutes: 120,
    });
  });

  it("Given the owner changes the start time to 5:00 PM, when they click Save changes, then editJob is sent with only `scheduledAt` (5:00 PM in the business zone, as UTC)", () => {
    const draft = withStart(startEdit(job()), FIVE_PM);

    const body = editBody(draft, []);

    expect(body).toEqual({ businessId: BUSINESS, scheduledAt: FIVE_PM });
  });

  it("Given the owner changes nothing, when they click Save changes, then nothing is sent and the drawer shows the job again", () => {
    const draft = startEdit(job());

    const body = editBody(draft, []);

    expect(body).toBeNull();
  });

  it("Given only the text of the job's own field changed, then the type and all its fields are sent; unchanged, nothing is", () => {
    const what = { key: "what", label: "What is the job?", type: "text", required: true } as const;
    const saved = job({ customFieldList: [{ key: "what", label: what.label, value: "Gate" }] });
    const draft = startEdit(saved);

    expect(editBody(draft, [what])).toBeNull();
    expect(editBody(withField(draft, "what", "Gate hinge"), [what])).toEqual({
      businessId: BUSINESS,
      jobTypeId: AC,
      customFields: { what: "Gate hinge" },
    });
  });

  it("Given a job type with a required custom field, when the save answers 400 with path `customFields.<key>`, then it stands under that field, and one on jobTypeId under Job type", () => {
    const places = [problemField("customFields.key_code"), problemField("jobTypeId")];

    expect(places).toEqual(["customFields.key_code", "jobType"]);
  });

  it("Given the save answers 400 with path `durationMinutes`, when it comes back, then its message shows under Length", () => {
    const places = [problemField("durationMinutes"), problemField("scheduledAt")];

    expect(places).toEqual(["length", "startTime"]);
  });
});

describe("Web Edit job in the new look (B959)", () => {
  const head = (parts: Partial<JobDetail>) => editHead({ ...job(), ...parts } as JobDetail);
  const customer = { name: "Grace Kim" } as JobDetail["customer"];

  it("Given a customer and a tech, then the title says whose job and its number, and the line who has it", () => {
    expect(head({ customer, number: 1003, techName: "Dana Stone" })).toEqual({
      title: `Edit Grace Kim's job #${1003}`,
      facts: "Dana has it",
    });
  });

  it("Given no customer's name and no tech, then the number alone, and that nobody has it", () => {
    const { title, facts } = head({ number: 1003, techName: null, status: "new" });
    expect(title).toBe(`Edit job #${1003}`);
    expect(facts).not.toContain("has it");
  });

  it("Given the owner's own job, then no message is promised; given a tech's, then their first name", () => {
    const one = { ...job(), techId: DANI, techName: "Dana Stone" } as JobDetail;
    expect(messageLine(one, DANI)).toBeNull();
    expect(messageLine(one, null)).toBe("Dana gets a message when you save.");
  });
});
