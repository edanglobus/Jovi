// Sends a tech's own job (B436). With no answer the job may be saved, so `sent` in the draft remembers it:
// unchanged, the same id is sent again; changed, the first one is undone before the new one goes.
// Spec: agent-os/specs/2026-12-24-0600-phone-tech-adds-job (Saving)
import { type ApiResult, addOwnJob, type JobType, undoOwnJob } from "@jovi/shared";
import type { NewJobDraft } from "./form";
import { toOwnBody } from "./own-job";
import { outcomeOf, type SendOutcome } from "./send";

export type OwnJobOutcome =
  | SendOutcome
  /** 403 or 404: the business turned the tech off, or they left it. */
  | { kind: "not_allowed" }
  /** 409 job_id_taken: saved before, and not theirs any more. */
  | { kind: "id_taken" }
  /** The first send was saved, too long ago to undo: nothing more is sent. */
  | { kind: "already_saved"; businessId: string }
  /** The person left meanwhile: the job is not sent as the next one's. */
  | { kind: "signed_out" };

export type OwnJobCall = (
  route: typeof addOwnJob | typeof undoOwnJob,
  input: { params?: { jobId: string }; body: object },
) => Promise<ApiResult<unknown>>;

interface Deps {
  call: OwnJobCall;
  /** Keeps `sent` with the draft; it is on the phone before the job leaves it. */
  remember(sent: NewJobDraft["sent"]): Promise<void>;
  /** The person who typed the job is still the one signed in. */
  isStillSignedIn(): boolean;
}

const isRefusal = (result: ApiResult<unknown>): boolean =>
  !result.ok && (result.status === 403 || result.status === 404);

/** Takes the first job away again; null: it is gone or never was, so the new one may go. */
async function undoFirst(
  { call }: Deps,
  { jobId, businessId }: NonNullable<NewJobDraft["sent"]>,
): Promise<OwnJobOutcome | null> {
  const result = await call(undoOwnJob, { params: { jobId }, body: { businessId } });
  if (result.ok || isRefusal(result)) return null;
  if (result.error.code === "undo_too_late") return { kind: "already_saved", businessId };
  return outcomeOf(result);
}

export async function sendOwnJob(
  deps: Deps,
  draft: NewJobDraft,
  job: { businessId: string; jobType: JobType; allowOpenJob: boolean },
): Promise<OwnJobOutcome> {
  const { sent } = draft;
  const stopped = sent && sent.jobId !== draft.id ? await undoFirst(deps, sent) : null;
  if (stopped) return stopped;
  await deps.remember({ jobId: draft.id, businessId: job.businessId });
  if (!deps.isStillSignedIn()) return { kind: "signed_out" };
  const result = await deps.call(addOwnJob, { body: toOwnBody(draft, job) });
  const outcome = ownOutcomeOf(result);
  if (provesNotSaved(outcome, sent?.jobId === draft.id)) await deps.remember(null);
  return outcome;
}

/**
 * Only these say the job is not there: a 500, 403 or 429 may follow a save. The open job check comes after
 * the API looks for this id, but the fields are checked before it, so a second try's 400 says nothing.
 */
const provesNotSaved = ({ kind }: OwnJobOutcome, wasSentBefore: boolean): boolean =>
  kind === "open_job" || (kind === "invalid" && !wasSentBefore);

function ownOutcomeOf(result: ApiResult<unknown>): OwnJobOutcome {
  if (isRefusal(result)) return { kind: "not_allowed" };
  if (!result.ok && result.error.code === "job_id_taken") return { kind: "id_taken" };
  return outcomeOf(result);
}
