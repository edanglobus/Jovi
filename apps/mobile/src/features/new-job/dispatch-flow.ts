// Send job (B79): Create job, then the chosen Who gets it option for the new job. The created job
// is kept, so Try again, "anyway" and Send again never make a second job. The API decides.
// Spec: agent-os/specs/2026-12-15-0549-who-gets-it
import {
  type ApiResult,
  type assignJob,
  type createJob,
  type FreeTechs,
  getFreeTechs,
  type JobType,
  listUnavailableTechs,
  sendOffers,
} from "@jovi/shared";
import { t } from "../../i18n";
import { type AssignOutcome, createAssignFlow } from "./assign";
import type { NewJobDraft } from "./form";
import { whoOf } from "./who";

export type DispatchOutcome =
  | AssignOutcome
  /** Offers went out: New job closes to Today with the toast (its Undo pulls this job back). */
  | { kind: "offers_sent"; count: number; jobId: string }
  /** 409 no_techs: the job exists, no one can take it now. */
  | { kind: "no_techs" }
  /** Pick techs: the sheet shows the Pick techs step for the created job. */
  | { kind: "pick_techs" }
  /** 400 for a picked tech: the API's words under the button, ticks stay. */
  | { kind: "offers_invalid"; message: string }
  | { kind: "offers_offline" }
  | { kind: "offers_failed"; error: { code: string; message: string } };

/** What `getFreeTechs` answered for the Pick techs step. */
export type FreeTechsLoad =
  /** unavailableIds is empty when that list failed: rows then show with no mark (B149). */
  | { kind: "loaded"; data: FreeTechs; unavailableIds: string[] }
  | { kind: "offline" }
  | { kind: "failed" };

type Input = {
  params?: { jobId: string };
  query?: { businessId: string };
  body?: Record<string, unknown>;
};
/** `api.call` from features/auth for the routes Send job uses; tests pass a fake. */
export type DispatchCall = (
  route:
    | typeof createJob
    | typeof assignJob
    | typeof sendOffers
    | typeof getFreeTechs
    | typeof listUnavailableTechs,
  input: Input,
) => Promise<ApiResult<unknown>>;

function offersOutcomeOf(result: ApiResult<unknown>): DispatchOutcome {
  if (result.ok) {
    const { job, offers } = result.value as { job: { id: string }; offers: unknown[] };
    return { kind: "offers_sent", count: offers.length, jobId: job.id };
  }
  const { code, message, details } = result.error;
  if (code === "no_techs") return { kind: "no_techs" };
  if (code === "service_unavailable") return { kind: "offers_offline" };
  // The problem is on a tech (path techIds.<n>): its words, else the top message.
  if (code === "validation_failed") {
    return { kind: "offers_invalid", message: details?.[0]?.message ?? message };
  }
  return { kind: "offers_failed", error: { code, message } };
}

export function createDispatchFlow(options: {
  call: DispatchCall;
  businessId: string;
  /** The person sending: I'll take it assigns to them. */
  selfId: string;
  /** `job.assign` here: without it only Create job is sent. */
  canAssign: boolean;
  /** After Create job succeeded: the screen clears the draft here. */
  onJobCreated?: () => Promise<void>;
  /** Last used business on New job (B80): saved once the job is created. */
  lastBusiness?: { save(businessId: string): Promise<void> };
}) {
  const { call, businessId, selfId, canAssign, lastBusiness } = options;
  const assignFlow = createAssignFlow({
    call,
    businessId,
    onJobCreated: async () => {
      // A failed write only loses the default for next time; the job is made.
      await lastBusiness?.save(businessId).catch((error: unknown) => {
        console.warn("last business save failed", error instanceof Error ? error.name : "unknown");
      });
      await options.onJobCreated?.();
    },
  });
  let jobId: string | null = null;
  /** What Try again repeats once the job exists. */
  let last: { kind: "assign" } | { kind: "offers"; techIds: string[] | undefined } | null = null;

  async function offer(techIds: string[] | undefined): Promise<DispatchOutcome> {
    if (!jobId) return { kind: "created" };
    last = { kind: "offers", techIds };
    const body = techIds ? { businessId, techIds } : { businessId };
    return offersOutcomeOf(await call(sendOffers, { params: { jobId }, body }));
  }

  return {
    async send(
      draft: NewJobDraft,
      job: { jobType: JobType; allowOpenJob?: boolean },
    ): Promise<DispatchOutcome> {
      const who = canAssign ? whoOf(draft) : null;
      const tech =
        who === "assign" ? draft.assignTo : who === "self" ? { id: selfId, name: "" } : null;
      const outcome: DispatchOutcome = await assignFlow.create({ ...draft, assignTo: tech }, job);
      if (tech) last = { kind: "assign" };
      if (outcome.kind !== "created" || tech || !who) return outcome;
      jobId = draft.id;
      if (who === "pick") return { kind: "pick_techs" };
      return offer(undefined);
    },
    assignAnyway: (): Promise<DispatchOutcome> => assignFlow.assignAnyway(),
    async tryAgain(): Promise<DispatchOutcome> {
      if (last?.kind === "offers") return offer(last.techIds);
      return assignFlow.tryAgain();
    },
    async loadFreeTechs(): Promise<FreeTechsLoad> {
      if (!jobId) return { kind: "failed" };
      const [result, unavailable] = await Promise.all([
        call(getFreeTechs, { params: { jobId }, query: { businessId } }),
        // Marks only (B149): a throw here must not block the list; the send still refuses them.
        call(listUnavailableTechs, { query: { businessId } }).catch((error: unknown) => {
          console.warn("unavailable techs load failed", {
            businessId,
            error: error instanceof Error ? error.name : "unknown",
          });
          return null;
        }),
      ]);
      if (result.ok) {
        const unavailableIds = unavailable?.ok
          ? (unavailable.value as { techIds: string[] }).techIds
          : [];
        return { kind: "loaded", data: result.value as FreeTechs, unavailableIds };
      }
      return result.error.code === "service_unavailable" ? { kind: "offline" } : { kind: "failed" };
    },
    sendPicked: (techIds: string[]) => offer(techIds),
    /** The X on Pick techs: no offer, the job stays new. */
    closePick: (): DispatchOutcome => ({ kind: "closed" }),
  };
}

export type DispatchFlow = ReturnType<typeof createDispatchFlow>;

/** Today's toast after offers went out. */
export const sentToastText = (count: number): string => t("newJob.sent.toast", { count });
