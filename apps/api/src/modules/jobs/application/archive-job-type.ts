// Archive a job type (B112): new jobs can't use it, jobs that use it keep it.
import type { JobTypesWriter } from "./ports";

export const archiveJobType =
  ({ jobTypes }: { jobTypes: Pick<JobTypesWriter, "archive"> }) =>
  async (
    userId: string,
    input: { businessId: string; jobTypeId: string },
  ): Promise<{ ok: true; value: { archivedAt: string } } | { ok: false; error: "not_found" }> => {
    const saved = await jobTypes.archive(userId, input.businessId, input.jobTypeId);
    if (saved.outcome === "archived") return { ok: true, value: { archivedAt: saved.archivedAt } };
    return { ok: false, error: "not_found" };
  };
