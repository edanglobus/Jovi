// Create a job (F1): check custom fields against the job type, then save job and customer.
import {
  type AddressPlace,
  type Customer,
  type CustomFields,
  type Job,
  scheduledInPast,
} from "@jovi/shared";
import { customFieldProblems, type FieldProblem, withoutBlanks } from "../domain/custom-fields";
import type { PlaceLookup } from "./place-lookup";
import type { JobsRepo, NewJobRefusal, NewJobRow } from "./ports";

/** placeId: the picked suggestion; the API looks up its place (B207). */
export type NewJob = Omit<NewJobRow, "place"> & { placeId?: string | undefined };

export type CreateJobError =
  | { code: "invalid"; problems: FieldProblem[] }
  | { code: "open_job_exists"; openJobIds: string[] }
  | { code: "job_id_taken" };

/** What was made, or why not: these refusals carry details, so not the string errors of Result. */
export type NewJobResult<T> = { ok: true; value: T } | { ok: false; error: CreateJobError };
export type CreateJobResult = NewJobResult<{ job: Job; customer: Customer | null }>;

const unknownJobType: CreateJobError = {
  code: "invalid",
  problems: [{ path: "jobTypeId", message: "Unknown job type" }],
};

/** Before the save of any new job (also add-own-job): custom fields checked, the pick's place read. */
export const checkNewJob =
  ({ jobs, places }: { jobs: Pick<JobsRepo, "jobTypeFields">; places: PlaceLookup }) =>
  async (
    userId: string,
    input: Pick<NewJob, "id" | "businessId" | "jobTypeId" | "customFields" | "placeId">,
  ): Promise<NewJobResult<{ customFields: CustomFields; place?: AddressPlace }>> => {
    const fields = await jobs.jobTypeFields(userId, input.businessId, input.jobTypeId);
    if (!fields) return { ok: false, error: unknownJobType };
    const customFields = withoutBlanks(input.customFields);
    const problems = customFieldProblems(fields, customFields);
    if (problems.length > 0) return { ok: false, error: { code: "invalid", problems } };

    const place = input.placeId
      ? await places(userId, input.businessId, input.placeId, { jobId: input.id, action: "create" })
      : null;
    return { ok: true, value: { customFields, ...(place ? { place } : {}) } };
  };

/** Why the database did not save a new job (also add-own-job). */
export function notSaved(refusal: NewJobRefusal): CreateJobError {
  switch (refusal.outcome) {
    case "open_job_exists":
      return { code: "open_job_exists", openJobIds: refusal.openJobIds };
    case "id_taken":
      return { code: "job_id_taken" };
    case "unknown_job_type":
      // Deleted between the two calls.
      return unknownJobType;
    case "scheduled_in_past":
      // The database clock decides, so a wrong phone clock can't save a past time.
      return { code: "invalid", problems: [{ ...scheduledInPast }] };
  }
}

export const createJob = (deps: { jobs: JobsRepo; places: PlaceLookup }) => {
  const check = checkNewJob(deps);
  return async (userId: string, input: NewJob): Promise<CreateJobResult> => {
    const checked = await check(userId, input);
    if (!checked.ok) return checked;
    const { placeId: _, ...row } = input;
    const saved = await deps.jobs.create(userId, { ...row, ...checked.value });
    switch (saved.outcome) {
      case "created":
      case "existing":
        return { ok: true, value: { job: saved.job, customer: saved.customer } };
      default:
        return { ok: false, error: notSaved(saved) };
    }
  };
};
