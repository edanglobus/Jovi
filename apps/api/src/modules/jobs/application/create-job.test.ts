import type { Customer, FieldDefinition, Job, PhoneE164 } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createJob, type NewJob } from "./create-job";
import { placeLookup } from "./place-lookup";
import type { AddressLookupFailure, JobIdState, JobsRepo, NewJobRow } from "./ports";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000f1";
/** No place lookups here: the route tests cover placeId (B207). */
const noPlace = async () => null;

const fields: FieldDefinition[] = [
  { key: "car_make", label: "Car make", type: "text", required: true },
  { key: "plate", label: "Plate", type: "text", required: false },
];
const customer: Customer = {
  id: CARLA,
  businessId: BUSINESS,
  phone: "+15551234567",
  name: "Carla",
  pastJobCount: 1,
  email: null,
  company: null,
  properties: [],
  lastAddress: "1 Main St",
};
const job: Job = {
  id: JOB,
  businessId: BUSINESS,
  number: 1001,
  customerId: CARLA,
  jobTypeId: TYPE,
  status: "new",
  techId: null,
  address: "1 Main St",
  scheduledAt: null,
  urgent: false,
  quotedPriceCents: null,
  leadSource: null,
  notes: null,
  customFields: { car_make: "Honda" },
  createdAt: "2026-12-13T22:30:00.000Z",
  stuck: false,
  durationMinutes: 60,
};
const input: NewJob = {
  id: JOB,
  businessId: BUSINESS,
  phone: "+15551234567" as PhoneE164,
  address: "1 Main St",
  jobTypeId: TYPE,
  urgent: false,
  customFields: { car_make: "Honda", plate: " " },
  allowOpenJob: false,
};

function fakeRepo(answer: Awaited<ReturnType<JobsRepo["create"]>>, typeFields = fields) {
  const created: NewJobRow[] = [];
  const repo: JobsRepo = {
    jobTypeFields: async (_user, _business, id) => (id === TYPE ? typeFields : null),
    jobTypeFieldsForEdit: async () => null,
    create: async (_user, row) => {
      created.push(row);
      return answer;
    },
  };
  return { repo, created };
}

describe("createJob", () => {
  it("given valid input, when the job is created, then blank custom fields are left out and the job and customer come back", async () => {
    const { repo, created } = fakeRepo({ outcome: "created", job, customer });
    const result = await createJob({ jobs: repo, places: noPlace })(OLIVE, input);
    expect(result).toEqual({ ok: true, value: { job, customer } });
    expect(created[0]?.customFields).toEqual({ car_make: "Honda" });
  });

  it("given a required custom field left out, when the job is created, then nothing is saved and the field is named", async () => {
    const { repo, created } = fakeRepo({ outcome: "created", job, customer });
    const result = await createJob({ jobs: repo, places: noPlace })(OLIVE, {
      ...input,
      customFields: {},
    });
    expect(result).toEqual({
      ok: false,
      error: {
        code: "invalid",
        problems: [{ path: "customFields.car_make", message: "Required" }],
      },
    });
    expect(created).toEqual([]);
  });

  it("given a job type not in the business, when the job is created, then jobTypeId is named", async () => {
    const { repo } = fakeRepo({ outcome: "created", job, customer });
    const result = await createJob({ jobs: repo, places: noPlace })(OLIVE, {
      ...input,
      jobTypeId: JOB,
    });
    expect(result).toEqual({
      ok: false,
      error: { code: "invalid", problems: [{ path: "jobTypeId", message: "Unknown job type" }] },
    });
  });

  it("given the database finds an open job, when the job is created, then its ids come back", async () => {
    const { repo } = fakeRepo({ outcome: "open_job_exists", openJobIds: [CARLA] });
    const result = await createJob({ jobs: repo, places: noPlace })(OLIVE, input);
    expect(result).toEqual({ ok: false, error: { code: "open_job_exists", openJobIds: [CARLA] } });
  });

  it("given the id is taken or the type was deleted meanwhile, when the job is created, then the matching error comes back", async () => {
    expect(
      await createJob({ jobs: fakeRepo({ outcome: "id_taken" }).repo, places: noPlace })(
        OLIVE,
        input,
      ),
    ).toEqual({
      ok: false,
      error: { code: "job_id_taken" },
    });
    expect(
      await createJob({ jobs: fakeRepo({ outcome: "unknown_job_type" }).repo, places: noPlace })(
        OLIVE,
        input,
      ),
    ).toEqual({
      ok: false,
      error: { code: "invalid", problems: [{ path: "jobTypeId", message: "Unknown job type" }] },
    });
  });
  it("given the repo answers scheduled_in_past, when createJob runs, then it answers invalid with the problem path scheduledAt and message Pick a time later than now", async () => {
    const { repo } = fakeRepo({ outcome: "scheduled_in_past" });

    const result = await createJob({ jobs: repo, places: noPlace })(OLIVE, input);

    expect(result).toEqual({
      ok: false,
      error: {
        code: "invalid",
        problems: [{ path: "scheduledAt", message: "Pick a time later than now" }],
      },
    });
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

describe("createJob when address search is off (B678)", () => {
  it.each([
    ["no address searches left", "search_off"],
    ["a business with no address search", "not_in_plan"],
  ] as const)(
    "Given %s, when a job is saved with a picked place, then it saves with the address as typed, and nothing is logged",
    async (_name, reason) => {
      const { repo, created } = fakeRepo({ outcome: "created", job, customer });
      const { places, lines } = lookupRefusedWith(reason, "free");

      const result = await createJob({ jobs: repo, places })(OLIVE, { ...input, placeId: "p1" });

      expect(result).toEqual({ ok: true, value: { job, customer } });
      expect(created[0]?.address).toBe("1 Main St");
      expect(created[0]?.place ?? null).toBeNull();
      expect(lines).toEqual([]);
    },
  );
});
