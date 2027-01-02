// The main button (B79, B379, B858): Create job, then the chosen Who gets it option for the new job. The created
// job is kept, so Try again and "anyway" never make a second job. The API decides.
// Specs: agent-os/specs/2026-12-15-0549-who-gets-it, 2026-12-27-1120-new-job-any-order
import {
  type ApiResult,
  actionKeys,
  type assignJob,
  type createJob,
  firstNameOf,
  type JobType,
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
  /** `name`: the one tech the owner picked, by first name. */
  | { kind: "offers_sent"; count: number; jobId: string; name: string | null; techIds: string[] }
  /** 409 no_techs: the job exists, no one can take it now. */
  | { kind: "no_techs" }
  /** 400 for a picked tech: the API's words over the button. */
  | { kind: "offers_invalid"; message: string }
  | { kind: "offers_offline" }
  | { kind: "offers_failed"; error: { code: string; message: string } };

type Input = {
  params?: { jobId: string };
  body?: Record<string, unknown>;
  idempotencyKey?: string;
};
/** `api.call` from features/auth for the routes Send job uses; tests pass a fake. */
export type DispatchCall = (
  route: typeof createJob | typeof assignJob | typeof sendOffers,
  input: Input,
) => Promise<ApiResult<unknown>>;

function offersOutcomeOf(result: ApiResult<unknown>, name: string | null): DispatchOutcome {
  if (result.ok) {
    const { job, offers } = result.value as {
      job: { id: string };
      offers: { techId: string }[];
    };
    const techIds = offers.map(({ techId }) => techId);
    return { kind: "offers_sent", count: offers.length, jobId: job.id, name, techIds };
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

/** The first name of the one tech the owner picked; null: several, or whoever is free. */
function onlyPicked(who: Who, { offerTo: picked }: NewJobDraft): string | null {
  const [one, ...others] = who === "pick" ? picked : [];
  return one && others.length === 0 ? firstNameOf(one.name) : null;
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
  let askedName: string | null = null;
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
    return offersOutcomeOf(result, askedName);
  }

  return {
    async send(
      draft: NewJobDraft,
      job: {
        jobType: JobType;
        /** What the button was drawn with, so what is sent is what it said. */
        can: WhoCan;
        allowOpenJob?: boolean;
        /** Everyone free, now or at the chosen time: the ones the owner saw. */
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
      // Also a busy one: the owner picked them by name.
      askedName = onlyPicked(who, draft);
      if (who === "pick") return offer({ techIds: draft.offerTo.map(({ id }) => id) });
      // Nobody is free now, Decide later, or no `job.assign`: the job waits in Needs you.
      const to = who === "all" ? offerTo({ freeTechIds, isLater }) : null;
      return to ? offer(to) : outcome;
    },
    /** Ask more people (B1035): the job waits, and these techs get it too. */
    askMore: (techIds: readonly string[]): Promise<DispatchOutcome> =>
      offer({ techIds: [...techIds] }),
    /** "I'll take it" while others are asked. */
    async take(): Promise<DispatchOutcome> {
      if (!jobId) return { kind: "created" };
      last = { kind: "assign" };
      return assignFlow.take({ jobId, techId: selfId });
    },
    assignAnyway: (): Promise<DispatchOutcome> => assignFlow.assignAnyway(),
    async tryAgain(): Promise<DispatchOutcome> {
      if (last?.kind === "offers") return offer(last.to);
      return assignFlow.tryAgain();
    },
    /** "Pick another tech": the job stays new. */
    closePick: (): DispatchOutcome => ({ kind: "closed" }),
  };
}

export type DispatchFlow = ReturnType<typeof createDispatchFlow>;

/** Today's toast after offers went out: "Sent to Mike", the word on the button, or how many got it (B957). */
export const sentToastText = (count: number, name?: string | null): string =>
  name ? t("newJob.sent.to", { name }) : t("day.sentTo", { count });
