// Rename a job type, change its price range (B112) or its questions (B751). Jobs keep the old ones: the
// database answers a new version when jobs use the type.
import type { FieldInput, JobType } from "@jovi/shared";
import { withFieldKeys } from "../domain/field-keys";
import type { EditJobTypeOutcome, JobTypeChanges, JobTypesReader, JobTypesWriter } from "./ports";

export type EditJobTypeError =
  | { code: Exclude<EditJobTypeOutcome["outcome"], "edited"> }
  /** `at`: the first question whose key the type doesn't have. */
  | { code: "unknown_question"; at: number };

export const editJobType =
  ({ jobTypes }: { jobTypes: Pick<JobTypesWriter, "edit"> & Pick<JobTypesReader, "list"> }) =>
  async (
    userId: string,
    input: Omit<JobTypeChanges, "fields"> & {
      businessId: string;
      jobTypeId: string;
      fields?: FieldInput[] | undefined;
    },
  ): Promise<{ ok: true; value: JobType } | { ok: false; error: EditJobTypeError }> => {
    const { businessId, jobTypeId, fields, ...changes } = input;
    if (fields?.some(({ key }) => key !== undefined)) {
      // Safe to read first: new questions always make a new version, so after a race this id is gone
      // and the edit answers not_found; the apps then read the list again.
      const all = await jobTypes.list(userId, businessId);
      const now = all.find(({ id }) => id === jobTypeId);
      if (!now) return { ok: false, error: { code: "not_found" } };
      const keys = new Set(now.fields.map(({ key }) => key));
      const at = fields.findIndex(({ key }) => key !== undefined && !keys.has(key));
      if (at >= 0) return { ok: false, error: { code: "unknown_question", at } };
    }
    const saved = await jobTypes.edit(userId, businessId, jobTypeId, {
      ...changes,
      ...(fields && { fields: withFieldKeys(fields) }),
    });
    if (saved.outcome === "edited") return { ok: true, value: saved.jobType };
    return { ok: false, error: { code: saved.outcome } };
  };
