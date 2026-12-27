// Create job (B79) on web: create, then the Who gets it step: offer it to the free techs, or give it
// to one person. The created job is kept, so Try again and Create anyway never make a second job.
// Specs: agent-os/specs/2026-12-23-0017-web-new-job-short, 2026-12-23-1120-offers-free-techs-only
import {
  type ApiResult,
  assignJob,
  createJob,
  type Job,
  type JobType,
  type OfferTo,
  offerTo,
  sendOffers,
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
  idempotencyKey?: string;
};
/** `getApi().call` for the routes Create job uses; tests pass a fake. */
export type DispatchCall = (
  route: typeof createJob | typeof sendOffers | typeof assignJob,
  input: Input,
) => Promise<ApiResult<unknown>>;

/** What is left to do with a job that was made. */
type NextStep =
  /** No `techIds`: everyone else. `only`: the API skips who can't get it, else it asks them all. */
  ({ kind: "offer" } & OfferTo) | { kind: "assign"; techId: string; allowOverlap: boolean };

export interface SendOptions {
  jobType: JobType;
  allowOpenJob?: boolean;
  /** The business's saved tax rate; null: none, or not known. */
  savedRate?: number | null;
  /** Everyone free: the ones the owner saw. */
  freeTechIds?: readonly string[] | undefined;
  /** A chosen time: the API checks who is free then. With neither, there is no board. */
  isLater?: boolean;
  /** Whose job it is with Me. */
  me?: string;
}

function nextStep(draft: NewJobDraft, options: SendOptions): NextStep | null {
  const assign = (techId: string | null | undefined): NextStep | null =>
    techId ? { kind: "assign", techId, allowOverlap: false } : null;
  if (draft.who === "one") return assign(draft.techId);
  // They were picked by name: the API is not to choose among them.
  if (draft.who === "few") return { kind: "offer", techIds: [...draft.techIds] };
  if (draft.who === "me") return assign(options.me);
  if (draft.who === "none") return null;
  const offer = offerTo(options);
  return offer && { kind: "offer", ...offer };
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

export function createDispatch(options: {
  call: DispatchCall;
  businessId: string;
  newKey: () => string;
}) {
  const { call, businessId, newKey } = options;
  /** The created job, while its next step is still to be sent. Try again keeps the key (B698). */
  let pending: { jobId: string; step: NextStep; key: string } | null = null;
  let madeNumber: number | null = null;

  async function run(jobId: string, step: NextStep, key: string): Promise<SendOutcome> {
    const params = { jobId };
    if (step.kind === "assign") {
      const { techId, allowOverlap } = step;
      const body = { businessId, techId, allowOverlap };
      return stepOutcome(await call(assignJob, { params, body }));
    }
    const { kind: _kind, ...offer } = step;
    const body = { businessId, ...offer };
    return stepOutcome(await call(sendOffers, { params, body, idempotencyKey: key }));
  }

  async function sendStep(): Promise<SendOutcome> {
    if (!pending) return { kind: "sent" };
    const outcome = await run(pending.jobId, pending.step, pending.key);
    if (outcome.kind === "sent" || outcome.kind === "no_techs") pending = null;
    return outcome;
  }

  return {
    /** Create job, then its Who gets it step. */
    async send(draft: NewJobDraft, send: SendOptions): Promise<SendOutcome> {
      const { jobType, allowOpenJob = false, savedRate = null } = send;
      const body = toCreateBody(draft, { businessId, jobType, allowOpenJob, savedRate });
      const created = await call(createJob, { body });
      const refused = createOutcome(created);
      if (refused) return refused;
      if (created.ok) madeNumber = (created.value as { job?: Job }).job?.number ?? null;
      const step = nextStep(draft, send);
      if (!step) {
        // Me or one tech with nobody to name: the job has no tech, so never say it was given out.
        const isAssign = draft.who === "me" || draft.who === "one";
        return isAssign
          ? { kind: "dispatch_failed", message: t("newJob.assign.nobody") }
          : { kind: "sent" };
      }
      pending = { jobId: draft.id, step, key: newKey() };
      return sendStep();
    },
    /** The made job's number, or null while none is made. */
    madeNumber: () => madeNumber,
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
