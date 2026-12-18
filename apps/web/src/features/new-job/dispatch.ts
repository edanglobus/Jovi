// Send job (B79) on web: Create job, then the chosen Who gets it for the new job. The created job
// is kept, so Try again, Create anyway and Assign anyway never make a second job. The API decides.
// Spec: agent-os/specs/2026-12-18-0900-web-new-job-drawer
import { type ApiResult, assignJob, createJob, type JobType, sendOffers } from "@jovi/shared";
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
  // The job exists from here on; only the offer or assign is left.
  | { kind: "no_techs" }
  | { kind: "tech_busy" }
  | { kind: "dispatch_offline" }
  | { kind: "dispatch_failed"; message: string };

type Input = { params?: { jobId: string }; body: Record<string, unknown> };
/** `getApi().call` for the routes Send job uses; tests pass a fake. */
export type DispatchCall = (
  route: typeof createJob | typeof sendOffers | typeof assignJob,
  input: Input,
) => Promise<ApiResult<unknown>>;

function createOutcome(result: ApiResult<unknown>): SendOutcome | null {
  if (result.ok) return null;
  const { code, message, details } = result.error;
  if (code === "open_job_exists") return { kind: "open_job" };
  if (code === "validation_failed")
    return { kind: "invalid", fieldErrors: fieldErrorsFrom(details) };
  if (code === "service_unavailable") return { kind: "offline" };
  return { kind: "failed", message };
}

function dispatchOutcome(result: ApiResult<unknown>): SendOutcome {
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
  /** The signed-in person: I'll take it assigns to them. */
  selfId: string;
  /** `job.assign` here: without it only Create job is sent. */
  canAssign: boolean;
}) {
  const { call, businessId, selfId, canAssign } = options;
  /** The created job and what is left to send for it. */
  let pending: { jobId: string; who: NewJobDraft["who"] } | null = null;

  function giveOut(allowOverlap: boolean): Promise<ApiResult<unknown>> {
    const { jobId, who } = pending as { jobId: string; who: NewJobDraft["who"] };
    return who === "self"
      ? call(assignJob, { params: { jobId }, body: { businessId, techId: selfId, allowOverlap } })
      : call(sendOffers, { params: { jobId }, body: { businessId } });
  }

  async function dispatch(allowOverlap: boolean): Promise<SendOutcome> {
    if (!pending) return { kind: "sent" };
    const outcome = dispatchOutcome(await giveOut(allowOverlap));
    if (outcome.kind === "sent" || outcome.kind === "no_techs") pending = null;
    return outcome;
  }

  return {
    /** Create job, then offer or assign. `who` is null when the person may not give jobs out. */
    async send(
      draft: NewJobDraft,
      job: { jobType: JobType; allowOpenJob?: boolean },
    ): Promise<SendOutcome> {
      const body = toCreateBody(draft, { businessId, ...job });
      const refused = createOutcome(await call(createJob, { body }));
      if (refused) return refused;
      if (!canAssign) return { kind: "sent" };
      pending = { jobId: draft.id, who: draft.who };
      return dispatch(false);
    },
    /** Sends only the offer or assign again. */
    tryAgain: (): Promise<SendOutcome> => dispatch(false),
    /** After tech_busy on I'll take it. */
    assignAnyway: (): Promise<SendOutcome> => dispatch(true),
  };
}

export type Dispatch = ReturnType<typeof createDispatch>;
