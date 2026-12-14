// Move a job on the way or arrived (F3). The database keeps the legal order and the event row.
import type { Job, MovableStatus, StatusPoint } from "@jovi/shared";
import type { JobStatusRepo } from "./ports";

export type MoveStatusError = { code: "illegal_status_change" | "not_yours" | "not_found" };

type Result = { ok: true; value: { job: Job } } | { ok: false; error: MoveStatusError };

export const moveStatus =
  ({ statuses }: { statuses: JobStatusRepo }) =>
  async (
    userId: string,
    input: {
      businessId: string;
      jobId: string;
      status: MovableStatus;
      location?: StatusPoint | undefined;
    },
  ): Promise<Result> => {
    const moved = await statuses.move(
      userId,
      input.businessId,
      input.jobId,
      input.status,
      input.location ?? null,
    );
    switch (moved.outcome) {
      case "moved":
        return { ok: true, value: { job: moved.job } };
      case "illegal":
        return { ok: false, error: { code: "illegal_status_change" } };
      case "not_yours":
      case "not_found":
        return { ok: false, error: { code: moved.outcome } };
    }
  };
