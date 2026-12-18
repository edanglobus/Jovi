// Create job (B79) on web: create, then offer it when Send to free techs is chosen. The created
// job is kept, so Try again and Create anyway never make a second job. The API decides who is free.
// Spec: agent-os/specs/2026-12-18-0900-web-new-job-drawer
import { type ApiResult, createJob, type JobType, sendOffers } from "@jovi/shared";
import { type FieldErrors, fieldErrorsFrom, type NewJobDraft, toCreateBody } from "./form";

export type SendOutcome =
  /** Created, and offered when asked: the drawer closes. */
  | { kind: "sent" }
  /** 409 open_job_exists: the warning; "Create anyway" sends again with allowOpenJob. */
  | { kind: "open_job" }
  | { kind: "invalid"; fieldErrors: FieldErrors }
  /** Create job did not reach the API: the draft stays. */
  | { kind: "offline" }
  | { kind: "failed"; message: string }
  // The job exists from here on; only the offer is left.
  | { kind: "no_techs" }
  | { kind: "dispatch_offline" }
  | { kind: "dispatch_failed"; message: string };

type Input = { params?: { jobId: string }; body: Record<string, unknown> };
/** `getApi().call` for the routes Create job uses; tests pass a fake. */
export type DispatchCall = (
  route: typeof createJob | typeof sendOffers,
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
  if (code === "service_unavailable") return { kind: "dispatch_offline" };
  return { kind: "dispatch_failed", message };
}

export function createDispatch(options: { call: DispatchCall; businessId: string }) {
  const { call, businessId } = options;
  /** The created job, while its offer is still to be sent. */
  let pending: string | null = null;

  async function offer(): Promise<SendOutcome> {
    if (!pending) return { kind: "sent" };
    const jobId = pending;
    const outcome = dispatchOutcome(
      await call(sendOffers, { params: { jobId }, body: { businessId } }),
    );
    if (outcome.kind === "sent" || outcome.kind === "no_techs") pending = null;
    return outcome;
  }

  return {
    /** Create job, then offer it for Send to free techs. */
    async send(
      draft: NewJobDraft,
      job: { jobType: JobType; allowOpenJob?: boolean },
    ): Promise<SendOutcome> {
      const body = toCreateBody(draft, { businessId, ...job });
      const refused = createOutcome(await call(createJob, { body }));
      if (refused) return refused;
      if (draft.who === "none") return { kind: "sent" };
      pending = draft.id;
      return offer();
    },
    /** Sends only the offer again. */
    tryAgain: offer,
  };
}

export type Dispatch = ReturnType<typeof createDispatch>;
