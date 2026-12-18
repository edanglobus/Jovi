// Take back (B109, B234): the owner takes a job from its tech at any open status, to Unassigned or
// straight to another person. The database tells the old and the new tech in the same transaction.
// Spec: agent-os/specs/2026-12-15-1947-take-back-job, agent-os/specs/2026-12-18-1800-take-back-any-status
import type { FieldProblem, Job } from "@jovi/shared";
import type { OutboxDeliverer } from "../../../platform/outbox";
import type { TakeBackRepo } from "./ports";

export type TakeBackError =
  | { code: "invalid"; problems: FieldProblem[] }
  | { code: "tech_busy"; busyJobIds: string[] }
  | { code: "not_found" | "illegal_status_change" };

type Result<T> = { ok: true; value: T } | { ok: false; error: TakeBackError };

/** Rows one take-back delivers; the timer takes the rest. Technical default, as for offers. */
const REQUEST_DELIVER_MAX = 5;

export const takeBackJob =
  ({
    takeBacks,
    outbox,
  }: {
    takeBacks: TakeBackRepo;
    outbox: Pick<OutboxDeliverer, "deliverDue">;
  }) =>
  async (
    userId: string,
    input: {
      businessId: string;
      jobId: string;
      techId?: string | undefined;
      allowOverlap: boolean;
    },
  ): Promise<Result<{ job: Job; techNotified: boolean; newTechNotified: boolean }>> => {
    const saved = await takeBacks.takeBack(userId, { ...input, techId: input.techId ?? null });
    switch (saved.outcome) {
      case "taken_back":
      case "unchanged":
        // The techs' pushes wait in the outbox: send them now, while Cloud Run gives the CPU.
        // deliverDue never throws; the timer retries.
        if (saved.techNotified || saved.newTechNotified) {
          await outbox.deliverDue(REQUEST_DELIVER_MAX);
        }
        return {
          ok: true,
          value: {
            job: saved.job,
            techNotified: saved.techNotified,
            newTechNotified: saved.newTechNotified,
          },
        };
      case "tech_busy":
        return { ok: false, error: { code: "tech_busy", busyJobIds: saved.busyJobIds } };
      case "bad_tech":
        return {
          ok: false,
          error: {
            code: "invalid",
            problems: [{ path: "techId", message: "Not an active member who can accept jobs" }],
          },
        };
      case "not_found":
        return { ok: false, error: { code: "not_found" } };
      case "illegal":
        return { ok: false, error: { code: "illegal_status_change" } };
    }
  };
