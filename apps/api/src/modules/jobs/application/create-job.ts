// Create a job (F1): check custom fields against the job type, then save job and customer.
import { type Customer, type Job, scheduledInPast } from "@jovi/shared";
import { customFieldProblems, type FieldProblem, withoutBlanks } from "../domain/custom-fields";
import type { PlaceLookup } from "./place-lookup";
import type { JobsRepo, NewJobRow } from "./ports";

/** placeId: the picked suggestion; the API looks up its place (B207). */
export type NewJob = Omit<NewJobRow, "place"> & { placeId?: string | undefined };

export type CreateJobError =
  | { code: "invalid"; problems: FieldProblem[] }
  | { code: "open_job_exists"; openJobIds: string[] }
  | { code: "job_id_taken" };

export type CreateJobResult =
  | { ok: true; value: { job: Job; customer: Customer | null } }
  | { ok: false; error: CreateJobError };

const unknownJobType: CreateJobResult = {
  ok: false,
  error: { code: "invalid", problems: [{ path: "jobTypeId", message: "Unknown job type" }] },
};

export const createJob =
  ({ jobs, places }: { jobs: JobsRepo; places: PlaceLookup }) =>
  async (userId: string, { placeId, ...input }: NewJob): Promise<CreateJobResult> => {
    const fields = await jobs.jobTypeFields(userId, input.businessId, input.jobTypeId);
    if (!fields) return unknownJobType;
    const customFields = withoutBlanks(input.customFields);
    const problems = customFieldProblems(fields, customFields);
    if (problems.length > 0) return { ok: false, error: { code: "invalid", problems } };

    const place = placeId
      ? await places(userId, input.businessId, placeId, { jobId: input.id, action: "create" })
      : null;
    const saved = await jobs.create(userId, {
      ...input,
      customFields,
      ...(place ? { place } : {}),
    });
    switch (saved.outcome) {
      case "created":
      case "existing":
        return { ok: true, value: { job: saved.job, customer: saved.customer } };
      case "open_job_exists":
        return { ok: false, error: { code: "open_job_exists", openJobIds: saved.openJobIds } };
      case "id_taken":
        return { ok: false, error: { code: "job_id_taken" } };
      case "unknown_job_type":
        // Deleted between the two calls.
        return unknownJobType;
      case "scheduled_in_past":
        // The database clock decides, so a wrong phone clock can't save a past time.
        return { ok: false, error: { code: "invalid", problems: [{ ...scheduledInPast }] } };
    }
  };
