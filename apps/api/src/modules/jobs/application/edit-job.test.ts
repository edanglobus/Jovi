// Edit a job before and after accept (spec 2026-12-15-1030-edit-job).
import type { FieldDefinition, Job } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { editJob } from "./edit-job";
import { type PlaceLookup, placeLookup } from "./place-lookup";
import type { AddressLookupFailure, EditOutcome, JobEditRepo, JobIdState } from "./ports";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";

const fields: FieldDefinition[] = [
  { key: "car_make", label: "Car make", type: "text", required: true },
  { key: "plate", label: "Plate", type: "text", required: false },
];
const job: Job = {
  id: JOB,
  businessId: BUSINESS,
  number: 1001,
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  jobTypeId: TYPE,
  status: "accepted",
  techId: "0193b6a0-7c00-7000-8000-0000000000a1",
  address: "2 Oak St",
  scheduledAt: null,
  urgent: false,
  quotedPriceCents: null,
  leadSource: null,
  notes: null,
  customFields: { car_make: "Honda" },
  createdAt: "2026-12-15T03:00:00.000Z",
  stuck: false,
  durationMinutes: 60,
};

function setup(answer: EditOutcome, places: PlaceLookup = async () => null) {
  const edited: unknown[][] = [];
  const typesRead: string[] = [];
  const deliverLimits: (number | undefined)[] = [];
  // Both reads, so the tests hold while edit-job moves to jobTypeFieldsForEdit (B112).
  const fieldsOf = async (id: string) => {
    typesRead.push(id);
    return id === TYPE ? fields : null;
  };
  const jobs = {
    jobTypeFields: async (_user: string, _business: string, id: string) => fieldsOf(id),
    jobTypeFieldsForEdit: async (_user: string, _business: string, _job: string, id: string) =>
      fieldsOf(id),
  };
  const edits: JobEditRepo = {
    edit: async (...args) => {
      edited.push(args);
      return answer;
    },
  };
  const outbox = {
    deliverDue: async (limit?: number) => {
      deliverLimits.push(limit);
    },
  };
  return {
    run: editJob({ jobs, edits, outbox, places }),
    edited,
    typesRead,
    deliverLimits,
  };
}

describe("editJob", () => {
  it("given an accepted job, when it is edited and the tech is notified, then the job comes back with techNotified true and the outbox delivers a few rows (5) in the request", async () => {
    const { run, edited, deliverLimits } = setup({ outcome: "edited", job, techNotified: true });

    const result = await run(OLIVE, { businessId: BUSINESS, jobId: JOB, address: "2 Oak St" });

    expect(result).toEqual({ ok: true, value: { job, techNotified: true } });
    expect(edited).toEqual([[OLIVE, BUSINESS, JOB, { address: "2 Oak St" }, false]]);
    expect(deliverLimits).toEqual([5]);
  });

  it("given a new job, when it is edited, then techNotified is false and the outbox is not asked", async () => {
    const { run, deliverLimits } = setup({ outcome: "edited", job, techNotified: false });

    const result = await run(OLIVE, { businessId: BUSINESS, jobId: JOB, urgent: true });

    expect(result).toEqual({ ok: true, value: { job, techNotified: false } });
    expect(deliverLimits).toEqual([]);
  });

  it("given no job type in the edit, when it is edited, then the job type's fields are not read", async () => {
    const { run, typesRead } = setup({ outcome: "edited", job, techNotified: false });

    await run(OLIVE, { businessId: BUSINESS, jobId: JOB, notes: "Gate 42" });

    expect(typesRead).toEqual([]);
  });

  it("given a job type and custom fields with a blank value, when it is edited, then the blank is left out", async () => {
    const { run, edited } = setup({ outcome: "edited", job, techNotified: false });

    await run(OLIVE, {
      businessId: BUSINESS,
      jobId: JOB,
      jobTypeId: TYPE,
      customFields: { car_make: "Ford", plate: " " },
    });

    expect(edited[0]?.[3]).toEqual({ jobTypeId: TYPE, customFields: { car_make: "Ford" } });
  });

  it("given custom fields that break the job type, when it is edited, then nothing is saved and the field is named", async () => {
    const { run, edited } = setup({ outcome: "edited", job, techNotified: false });

    const result = await run(OLIVE, {
      businessId: BUSINESS,
      jobId: JOB,
      jobTypeId: TYPE,
      customFields: {},
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: "invalid",
        problems: [{ path: "customFields.car_make", message: "Required" }],
      },
    });
    expect(edited).toEqual([]);
  });

  it("given an unknown job type, when it is edited, then nothing is saved and the answer names jobTypeId", async () => {
    const { run, edited } = setup({ outcome: "edited", job, techNotified: false });

    const result = await run(OLIVE, {
      businessId: BUSINESS,
      jobId: JOB,
      jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e9",
      customFields: {},
    });

    expect(result).toMatchObject({ ok: false, error: { problems: [{ path: "jobTypeId" }] } });
    expect(edited).toEqual([]);
  });

  it("given each refused database answer, when it is edited, then it maps to an error and the outbox is not asked", async () => {
    const cases: [EditOutcome, unknown][] = [
      [{ outcome: "illegal" }, { code: "illegal_status_change" }],
      [{ outcome: "not_found" }, { code: "not_found" }],
      [{ outcome: "unknown_job_type" }, { code: "invalid", problems: [{ path: "jobTypeId" }] }],
      [{ outcome: "scheduled_in_past" }, { code: "invalid", problems: [{ path: "scheduledAt" }] }],
    ];

    for (const [answer, error] of cases) {
      const { run, deliverLimits } = setup(answer);
      const result = await run(OLIVE, { businessId: BUSINESS, jobId: JOB, notes: "x" });
      expect(result).toMatchObject({ ok: false, error });
      expect(deliverLimits).toEqual([]);
    }
  });

  // Spec: agent-os/specs/2026-12-15-2100-edit-job-types (B112)
  it("given an open job whose type was renamed or archived, when the job's custom fields are edited with its own job type, then the fields are read for this job and the edit is saved", async () => {
    const read: unknown[][] = [];
    const edited: unknown[][] = [];
    const run = editJob({
      jobs: {
        jobTypeFieldsForEdit: async (...args: [string, string, string, string]) => {
          read.push(args);
          return fields;
        },
      },
      edits: {
        edit: async (...args) => {
          edited.push(args);
          return { outcome: "edited", job, techNotified: false };
        },
      },
      outbox: { deliverDue: async () => undefined },
      places: async () => null,
    });

    const result = await run(OLIVE, {
      businessId: BUSINESS,
      jobId: JOB,
      jobTypeId: TYPE,
      customFields: { car_make: "Ford" },
    });

    expect(result).toEqual({ ok: true, value: { job, techNotified: false } });
    expect(read).toEqual([[OLIVE, BUSINESS, JOB, TYPE]]);
    expect(edited).toEqual([
      [OLIVE, BUSINESS, JOB, { jobTypeId: TYPE, customFields: { car_make: "Ford" } }, false],
    ]);
  });

  // Spec: agent-os/specs/2026-12-19-0245-edit-time-reminder (B204)
  it("given an accepted job and a new scheduledAt that overlaps another job of its tech, when it is edited without allowOverlap, then the repo is asked with allowOverlap false and the answer is tech_busy with each clashing job", async () => {
    const busy = "0193b6a0-7c00-7000-8000-0000000000c2";
    const { run, edited, deliverLimits } = setup({ outcome: "tech_busy", busyJobIds: [busy] });

    const result = await run(OLIVE, {
      businessId: BUSINESS,
      jobId: JOB,
      scheduledAt: "2026-12-22T16:30:00.000Z",
    });

    expect(result).toEqual({ ok: false, error: { code: "tech_busy", busyJobIds: [busy] } });
    expect(edited).toEqual([
      [OLIVE, BUSINESS, JOB, { scheduledAt: "2026-12-22T16:30:00.000Z" }, false],
    ]);
    expect(deliverLimits).toEqual([]);
  });

  it("given the same edit with allowOverlap true, when it is edited, then the repo is asked with allowOverlap true and the job comes back with techNotified true", async () => {
    const { run, edited } = setup({ outcome: "edited", job, techNotified: true });

    const result = await run(OLIVE, {
      businessId: BUSINESS,
      jobId: JOB,
      scheduledAt: "2026-12-22T16:30:00.000Z",
      allowOverlap: true,
    });

    expect(result).toEqual({ ok: true, value: { job, techNotified: true } });
    expect(edited).toEqual([
      [OLIVE, BUSINESS, JOB, { scheduledAt: "2026-12-22T16:30:00.000Z" }, true],
    ]);
  });
});

// Spec: agent-os/specs/2026-12-25-2350-paid-features/b678.md (A job never stops)
/** The real place lookup, on an address search that refuses; it keeps each log line. */
function lookupRefusedWith(reason: AddressLookupFailure, state: JobIdState) {
  const lines: string[] = [];
  const places = placeLookup({
    addresses: {
      suggest: async () => ({ ok: false, error: reason }),
      resolve: async () => ({ ok: false, error: reason }),
    },
    rights: { check: async () => undefined },
    jobIds: { state: async () => state },
    picks: { find: async () => null, remember: async () => undefined },
    logger: { warn: (line) => lines.push(line), error: (line) => lines.push(line) },
  });
  return { places, lines };
}

describe("editJob when address search is off (B678)", () => {
  it.each([
    ["no address searches left", "search_off"],
    ["a business with no address search", "not_in_plan"],
  ] as const)(
    "Given %s, when a job is edited with a picked place, then it saves with the address as typed, and nothing is logged",
    async (_name, reason) => {
      const { places, lines } = lookupRefusedWith(reason, "here");
      const { run, edited } = setup({ outcome: "edited", job, techNotified: false }, places);

      const result = await run(OLIVE, {
        businessId: BUSINESS,
        jobId: JOB,
        address: "2 Oak St",
        placeId: "p1",
      });

      expect(result).toMatchObject({ ok: true });
      expect(edited[0]?.[3]).toEqual({ address: "2 Oak St", place: null });
      expect(lines).toEqual([]);
    },
  );
});
