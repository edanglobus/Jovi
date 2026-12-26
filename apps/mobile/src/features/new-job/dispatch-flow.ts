// The main button (B79, B379): Create job, then the chosen Who gets it option for the new job. The created job
// is kept, so Try again, "anyway" and Send again never make a second job. The API decides.
// Specs: agent-os/specs/2026-12-15-0549-who-gets-it, 2026-12-23-1435-phone-new-job-short
import {
  type ApiResult,
  actionKeys,
  type assignJob,
  type createJob,
  type FreeTechs,
  getFreeTechs,
  type JobType,
  listUnavailableTechs,
  type OfferTo,
  offerTo,
  sendOffers,
} from "@jovi/shared";
import { t } from "../../i18n";
import { type AssignOutcome, createAssignFlow } from "./assign";
import type { NewJobDraft, Who } from "./form";
import { type WhoCan, whoOf } from "./who";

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
  idempotencyKey?: string;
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

/** Who `assignJob` names: the picked tech, or the sender for Me; null: no assign. */
function techFor(who: Who, draft: NewJobDraft, selfId: string): NewJobDraft["assignTo"] {
  if (who === "self") return { id: selfId, name: "" };
  return who === "assign" ? draft.assignTo : null;
}

export function createDispatchFlow(options: {
  call: DispatchCall;
  newKey: () => string;
  businessId: string;
  /** The person sending: Me assigns to them. */
  selfId: string;
  /** After Create job succeeded: the screen clears the draft here. */
  onJobCreated?: () => Promise<void>;
  /** Last used business on New job (B80): saved once the job is created. */
  lastBusiness?: { save(businessId: string): Promise<void> };
}) {
  const { call, businessId, selfId, lastBusiness } = options;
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
  // One Idempotency-Key per offer to these techs, kept until it worked (B698).
  const keys = actionKeys(options.newKey);
  let jobId: string | null = null;
  /** What Try again repeats once the job exists. */
  let last: { kind: "assign" } | { kind: "offers"; to: OfferTo } | null = null;

  async function offer(to: OfferTo): Promise<DispatchOutcome> {
    if (!jobId) return { kind: "created" };
    last = { kind: "offers", to };
    const body = { businessId, ...to };
    const wish = { ...to, techIds: to.techIds && [...to.techIds].sort() };
    const idempotencyKey = keys.keyFor(wish);
    const result = await call(sendOffers, { params: { jobId }, body, idempotencyKey });
    if (result.ok) keys.done(wish);
    return offersOutcomeOf(result);
  }

  return {
    async send(
      draft: NewJobDraft,
      job: {
        jobType: JobType;
        /** What the button was drawn with, so what is sent is what it said. */
        can: WhoCan;
        allowOpenJob?: boolean;
        /** All free techs, now or at the chosen time: the ones the owner saw. */
        freeTechIds?: readonly string[];
        /** A chosen time: with no ids the API finds who is free then. With neither, there is no board. */
        isLater?: boolean;
      },
    ): Promise<DispatchOutcome> {
      const { can, freeTechIds, isLater, ...create } = job;
      const who = whoOf(draft, can);
      const tech = techFor(who, draft, selfId);
      const outcome: DispatchOutcome = await assignFlow.create(
        { ...draft, assignTo: tech },
        create,
      );
      if (tech) last = { kind: "assign" };
      if (outcome.kind !== "created" || tech) return outcome;
      jobId = draft.id;
      if (who === "pick") return { kind: "pick_techs" };
      // Nobody is free now, Decide later, or no `job.assign`: the job waits in Needs you.
      const to = who === "all" ? offerTo({ freeTechIds, isLater }) : null;
      return to ? offer(to) : outcome;
    },
    assignAnyway: (): Promise<DispatchOutcome> => assignFlow.assignAnyway(),
    async tryAgain(): Promise<DispatchOutcome> {
      if (last?.kind === "offers") return offer(last.to);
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
    sendPicked: (techIds: string[]) => offer({ techIds }),
    /** The X on Pick techs: no offer, the job stays new. */
    closePick: (): DispatchOutcome => ({ kind: "closed" }),
  };
}

export type DispatchFlow = ReturnType<typeof createDispatchFlow>;

/** Today's toast after offers went out. */
export const sentToastText = (count: number): string => t("newJob.sent.toast", { count });
