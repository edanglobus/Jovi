// Add a job type to the business (B112, product spec 8.5: job types are data, fully editable).
import type { FieldInput, JobType } from "@jovi/shared";
import { withFieldKeys } from "../domain/field-keys";
import type { JobTypesWriter, NewJobType } from "./ports";

export type AddJobTypeError = "job_type_name_taken" | "job_types_full" | "idempotency_key_reused";

const errors = {
  name_taken: "job_type_name_taken",
  full: "job_types_full",
  reused: "idempotency_key_reused",
} as const;

export const addJobType =
  ({ jobTypes }: { jobTypes: Pick<JobTypesWriter, "add"> }) =>
  async (
    userId: string,
    { fields, ...jobType }: Omit<NewJobType, "fields"> & { fields?: FieldInput[] | undefined },
    once: { key: string; requestHash: string },
  ): Promise<{ ok: true; value: JobType } | { ok: false; error: AddJobTypeError }> => {
    const saved = await jobTypes.add(
      userId,
      { ...jobType, fields: withFieldKeys(fields ?? []) },
      once,
    );
    if (saved.outcome === "added") return { ok: true, value: saved.jobType };
    return { ok: false, error: errors[saved.outcome] };
  };
