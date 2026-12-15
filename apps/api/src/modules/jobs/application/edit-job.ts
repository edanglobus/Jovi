// Edit a job before it closes (F1): free before accept; after accept the database tells the tech.
import {
  type CustomFields,
  type FieldProblem,
  type NumberedJob,
  scheduledInPast,
} from "@jovi/shared";
import type { OutboxDeliverer } from "../../../platform/outbox";
import { customFieldProblems, withoutBlanks } from "../domain/custom-fields";
import type { JobChanges, JobEditRepo, JobsRepo } from "./ports";

export type EditJobError =
  | { code: "invalid"; problems: FieldProblem[] }
  | { code: "illegal_status_change" | "not_found" };

/** Rows one edit delivers; the timer takes the rest. Technical default, same as sendOffers. */
const REQUEST_DELIVER_MAX = 5;

type EditJobResult =
  | { ok: true; value: { job: NumberedJob; techNotified: boolean } }
  | { ok: false; error: EditJobError };

const fail = (error: EditJobError): EditJobResult => ({ ok: false, error });
const invalid = (problem: FieldProblem) => fail({ code: "invalid", problems: [problem] });
const unknownJobType = () => invalid({ path: "jobTypeId", message: "Unknown job type" });

export const editJob =
  ({
    jobs,
    edits,
    outbox,
  }: {
    jobs: Pick<JobsRepo, "jobTypeFields">;
    edits: JobEditRepo;
    outbox: Pick<OutboxDeliverer, "deliverDue">;
  }) =>
  async (
    userId: string,
    input: JobChanges & { businessId: string; jobId: string },
  ): Promise<EditJobResult> => {
    const { businessId, jobId, ...sent } = input;
    /** Reads the job type's fields and checks the values (same as create); answers the non-blank ones. */
    const checkFields = async (
      jobTypeId: string,
      values: CustomFields,
    ): Promise<{ refused: EditJobResult } | { customFields: CustomFields }> => {
      const fields = await jobs.jobTypeFields(userId, businessId, jobTypeId);
      if (!fields) return { refused: unknownJobType() };
      const customFields = withoutBlanks(values);
      const problems = customFieldProblems(fields, customFields);
      if (problems.length > 0) return { refused: fail({ code: "invalid", problems }) };
      return { customFields };
    };
    // Blank notes clear them, like null.
    const changes: JobChanges = sent.notes === "" ? { ...sent, notes: null } : sent;
    if (changes.jobTypeId !== undefined) {
      const checked = await checkFields(changes.jobTypeId, changes.customFields ?? {});
      if ("refused" in checked) return checked.refused;
      changes.customFields = checked.customFields;
    }

    const saved = await edits.edit(userId, businessId, jobId, changes);
    switch (saved.outcome) {
      case "edited":
        // The database wrote the push to the outbox with the edit. Deliver it in the request;
        // deliverDue never throws, the timer retries.
        if (saved.techNotified) await outbox.deliverDue(REQUEST_DELIVER_MAX);
        return { ok: true, value: { job: saved.job, techNotified: saved.techNotified } };
      case "illegal":
        return fail({ code: "illegal_status_change" });
      case "not_found":
        return fail({ code: "not_found" });
      case "unknown_job_type":
        // Deleted between the two calls.
        return unknownJobType();
      case "scheduled_in_past":
        // The database clock decides, and only for a changed time.
        return invalid({ ...scheduledInPast });
    }
  };
