// Rename a job type change its price range (B112) or its questions (B751). Jobs keep the old ones: the
// database answers a new version when jobs use the type.
import type { FieldInput, JobType } from "@jovi/shared";
import { withFieldKeys } from "../domain/field-keys";
import type { EditJobTypeOutcome, JobTypeChanges, JobTypesWriter } from "./ports";

export type EditJobTypeError = Exclude<EditJobTypeOutcome["outcome"], "edited">;

export const editJobType =
  ({ jobTypes }: { jobTypes: Pick<JobTypesWriter, "edit"> }) =>
  async (
    userId: string,
    input: Omit<JobTypeChanges, "fields"> & {
      businessId: string;
      jobTypeId: string;
      fields?: FieldInput[] | undefined;
    },
  ): Promise<{ ok: true; value: JobType } | { ok: false; error: EditJobTypeError }> => {
    const { businessId, jobTypeId, fields, ...changes } = input;
    const saved = await jobTypes.edit(userId, businessId, jobTypeId, {
      ...changes,
      ...(fields && { fields: withFieldKeys(fields) }),
    });
    if (saved.outcome === "edited") return { ok: true, value: saved.jobType };
    return { ok: false, error: saved.outcome };
  };
