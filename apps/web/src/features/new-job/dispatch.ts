// Create job (B79) on web: create, then the Who gets it step: offer it to the free techs, or give it
// to one person. The created job is kept, so Try again and Create anyway never make a second job.
// Spec: agent-os/specs/2026-12-23-0017-web-new-job-short
import {
  type ApiResult,
  assignJob,
  createJob,
  type FreeTechs,
  getBoard,
  getFreeTechs,
  type JobType,
  sendOffers,
  type TodayTech,
} from "@jovi/shared";
import { t } from "../../i18n";
import { type FieldErrors, fieldErrorsFrom, type NewJobDraft, toCreateBody } from "./form";

export type SendOutcome =
  /** Created, and given out when asked: the drawer closes. */
  | { kind: "sent" }
  /** 409 open_job_exists: the warning; "Create anyway" sends again with allowOpenJob. */
  | { kind: "open_job" }
  | { kind: "invalid"; fieldErrors: FieldErrors }
  /** Create job did not reach the API: the draft stays. */
  | { kind: "offline" }
  | { kind: "failed"; message: string }
  // The job exists from here on; only its next step is left.
  | { kind: "no_techs" }
  /** 409 tech_busy: assign anyway, or leave the job with no tech. */
  | { kind: "tech_busy" }
  | { kind: "dispatch_offline" }
  | { kind: "dispatch_failed"; message: string };

type Input = {
  params?: { jobId: string };
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
};
/** `getApi().call` for the routes Create job uses; tests pass a fake. */
export type DispatchCall = (
  route:
    | typeof createJob
    | typeof sendOffers
    | typeof assignJob
    | typeof getFreeTechs
    | typeof getBoard,
  input: Input,
) => Promise<ApiResult<unknown>>;

/** What is left to do with a job that was made. */
type NextStep =
  /** No `techIds`: the API offers it to everyone else who takes offers. */
  | { kind: "offer"; techIds?: readonly string[] }
  /** Who is free then is known only once the job exists. */
  | { kind: "find_free"; leaveOut: readonly string[] }
  | { kind: "assign"; techId: string; allowOverlap: boolean };

export interface SendOptions {
  jobType: JobType;
  allowOpenJob?: boolean;
  /** All free techs, now: the ones the owner saw. */
  freeTechIds?: readonly string[] | undefined;
  /** All free techs, later: never offered. With neither list there is no board to name techs from. */
  leaveOut?: readonly string[] | undefined;
  /** Whose job it is with Me. */
  me?: string;
}

function nextStep(draft: NewJobDraft, options: SendOptions): NextStep | null {
  const assign = (techId: string | null | undefined): NextStep | null =>
    techId ? { kind: "assign", techId, allowOverlap: false } : null;
  if (draft.who === "one") return assign(draft.techId);
  if (draft.who === "me") return assign(options.me);
  if (draft.who === "none") return null;
  const { freeTechIds: techIds, leaveOut } = options;
  if (techIds) return techIds.length > 0 ? { kind: "offer", techIds } : null;
  // `getFreeTechs` also lists who takes no offers, and one of them named refuses the whole send.
  return leaveOut ? { kind: "find_free", leaveOut } : { kind: "offer" };
}

function createOutcome(result: ApiResult<unknown>): SendOutcome | null {
  if (result.ok) return null;
  const { code, message, details } = result.error;
  if (code === "open_job_exists") return { kind: "open_job" };
  if (code === "validation_failed")
    return { kind: "invalid", fieldErrors: fieldErrorsFrom(details) };
  if (code === "service_unavailable") return { kind: "offline" };
  return { kind: "failed", message };
}

function stepOutcome(result: ApiResult<unknown>): SendOutcome {
  if (result.ok) return { kind: "sent" };
  const { code, message } = result.error;
  if (code === "no_techs") return { kind: "no_techs" };
  if (code === "tech_busy") return { kind: "tech_busy" };
  if (code === "service_unavailable") return { kind: "dispatch_offline" };
  return { kind: "dispatch_failed", message };
}

export function createDispatch(options: { call: DispatchCall; businessId: string }) {
  const { call, businessId } = options;
  /** The created job, while its next step is still to be sent. */
  let pending: { jobId: string; step: NextStep } | null = null;

  const postOffers = (jobId: string, techIds?: readonly string[]) =>
    call(sendOffers, {
      params: { jobId },
      body: { businessId, ...(techIds ? { techIds: [...techIds] } : {}) },
    });

  async function offer(jobId: string, techIds?: readonly string[]): Promise<SendOutcome> {
    const sent = await postOffers(jobId, techIds);
    if (sent.ok || !techIds || sent.error.code !== "validation_failed") return stepOutcome(sent);
    // The board was old: one tech who stopped taking offers refuses all. Once more, without them.
    const board = await call(getBoard, { query: { businessId } });
    if (!board.ok) return stepOutcome(sent);
    const { techs } = board.value as { techs: TodayTech[] };
    const still = techIds.filter((id) => techs.some((tech) => tech.id === id && tech.available));
    if (still.length === techIds.length) return stepOutcome(sent);
    return still.length > 0 ? stepOutcome(await postOffers(jobId, still)) : { kind: "no_techs" };
  }

  async function run(jobId: string, step: NextStep): Promise<SendOutcome> {
    if (step.kind === "offer") return offer(jobId, step.techIds);
    if (step.kind === "assign") {
      const { techId, allowOverlap } = step;
      const body = { businessId, techId, allowOverlap };
      return stepOutcome(await call(assignJob, { params: { jobId }, body }));
    }
    const found = await call(getFreeTechs, { params: { jobId }, query: { businessId } });
    if (!found.ok) return stepOutcome(found);
    const techIds = (found.value as FreeTechs).techs
      .filter((tech) => tech.overlapMinutes === 0 && !step.leaveOut.includes(tech.id))
      .map((tech) => tech.id);
    return techIds.length > 0 ? offer(jobId, techIds) : { kind: "no_techs" };
  }

  async function sendStep(): Promise<SendOutcome> {
    if (!pending) return { kind: "sent" };
    const outcome = await run(pending.jobId, pending.step);
    if (outcome.kind === "sent" || outcome.kind === "no_techs") pending = null;
    return outcome;
  }

  return {
    /** Create job, then its Who gets it step. */
    async send(draft: NewJobDraft, send: SendOptions): Promise<SendOutcome> {
      const { jobType, allowOpenJob = false } = send;
      const body = toCreateBody(draft, { businessId, jobType, allowOpenJob });
      const refused = createOutcome(await call(createJob, { body }));
      if (refused) return refused;
      const step = nextStep(draft, send);
      if (!step) {
        // Me or One tech with nobody to name: the job has no tech, so never say it was given out.
        const isAssign = draft.who === "me" || draft.who === "one";
        return isAssign
          ? { kind: "dispatch_failed", message: t("newJob.assign.nobody") }
          : { kind: "sent" };
      }
      pending = { jobId: draft.id, step };
      return sendStep();
    },
    /** Sends only the step that failed. */
    tryAgain: sendStep,
    /** The owner saw that the tech is busy. */
    assignAnyway(): Promise<SendOutcome> {
      if (pending?.step.kind === "assign") {
        pending = { ...pending, step: { ...pending.step, allowOverlap: true } };
      }
      return sendStep();
    },
  };
}

export type Dispatch = ReturnType<typeof createDispatch>;
