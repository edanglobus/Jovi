// Move a job on the way or arrived (F3). The database keeps the legal order and the event row.
import { err, type Job, type MovableStatus, ok, type Result, type StatusPoint } from "@jovi/shared";
import type { JobStatusRepo } from "./ports";

export type MoveStatusError = "illegal_status_change" | "job_tech_changed" | "not_found";

export const moveStatus =
  ({ statuses }: { statuses: JobStatusRepo }) =>
  async (
    userId: string,
    input: {
      businessId: string;
      jobId: string;
      status: MovableStatus;
      location?: StatusPoint | undefined;
      /** The tech the person saw on the job. */
      techId?: string | undefined;
    },
  ): Promise<Result<{ job: Job }, MoveStatusError>> => {
    const moved = await statuses.move(
      userId,
      input.businessId,
      input.jobId,
      input.status,
      input.location ?? null,
      input.techId,
    );
    switch (moved.outcome) {
      case "moved":
        return ok({ job: moved.job });
      case "illegal":
        return err("illegal_status_change");
      case "job_tech_changed":
      case "not_found":
        return err(moved.outcome);
    }
  };
