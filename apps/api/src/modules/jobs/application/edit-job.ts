// Edit a job before it closes (F1): free before accept; after accept the database tells the tech.
import { type CustomFields, type FieldProblem, type Job, scheduledInPast } from "@jovi/shared";
import { type OutboxDeliverer, REQUEST_DELIVER_MAX } from "../../../platform/outbox";
import { customFieldProblems, withoutBlanks } from "../domain/custom-fields";
import type { PlaceLookup } from "./place-lookup";
import type { JobChanges, JobEditRepo, JobsRepo } from "./ports";

export type EditJobError =
  | { code: "invalid"; problems: FieldProblem[] }
  | { code: "illegal_status_change" | "not_found" }
  | { code: "tech_busy"; busyJobIds: string[] };

type EditJobResult =
  | { ok: true; value: { job: Job; techNotified: boolean } }
  | { ok: false; error: EditJobError };

const fail = (error: EditJobError): EditJobResult => ({ ok: false, error });
const invalid = (problem: FieldProblem) => fail({ code: "invalid", problems: [problem] });
const unknownJobType = () => invalid({ path: "jobTypeId", message: "Unknown job type" });

/** A new address with a pick: its looked-up place. Else undefined, and the repo clears it (B62). */
const placeOf = async (
  places: PlaceLookup,
  edit: {
    userId: string;
    businessId: string;
    jobId: string;
    placeId?: string | undefined;
    address?: string | undefined;
  },
) =>
  edit.address !== undefined && edit.placeId
    ? places(edit.userId, edit.businessId, edit.placeId, { jobId: edit.jobId, action: "edit" })
    : undefined;

export const editJob =
  ({
    jobs,
    edits,
    outbox,
    places,
  }: {
    jobs: Pick<JobsRepo, "jobTypeFieldsForEdit">;
    edits: JobEditRepo;
    outbox: Pick<OutboxDeliverer, "deliverDue">;
    places: PlaceLookup;
  }) =>
  async (
    userId: string,
    input: Omit<JobChanges, "place"> & {
      businessId: string;
      jobId: string;
      /** Only with a new address (B207): the picked suggestion, looked up here. */
      placeId?: string | undefined;
      /** The owner saw the overlap warning and saves anyway (B204). */
      allowOverlap?: boolean | undefined;
    },
  ): Promise<EditJobResult> => {
    const { businessId, jobId, placeId, allowOverlap = false, ...sent } = input;
    /**
     * Reads the job type's fields and checks the values (same as create); answers the non-blank
     * ones. The job's own type passes even when renamed or archived since (B112).
     */
    const checkFields = async (
      jobTypeId: string,
      values: CustomFields,
    ): Promise<{ refused: EditJobResult } | { customFields: CustomFields }> => {
      const fields = await jobs.jobTypeFieldsForEdit(userId, businessId, jobId, jobTypeId);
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
    changes.place = await placeOf(places, {
      userId,
      businessId,
      jobId,
      placeId,
      address: changes.address,
    });

    const saved = await edits.edit(userId, businessId, jobId, changes, allowOverlap);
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
      case "tech_busy":
        return fail({ code: "tech_busy", busyJobIds: saved.busyJobIds });
      case "scheduled_in_past":
        // The database clock decides, and only for a changed time.
        return invalid({ ...scheduledInPast });
    }
  };
