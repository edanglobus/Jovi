// Estimates (light F16, B332): a job's priced lines, sent to the customer before the work. The
// money, numbers, frozen copy and rights all live in the database functions, so these use cases
// only turn the outcomes into results. Spec: agent-os/specs/2026-12-22-1400-estimates
import { type Estimate, type EstimateDecision, err, ok, type Result } from "@jovi/shared";
import { type OutboxDeliverer, REQUEST_DELIVER_MAX } from "../../../platform/outbox";
import type {
  DecideEstimateOutcome,
  EstimateChanges,
  EstimatesRepo,
  HandDecision,
  OnceEstimateOutcome,
  OnceRequest,
  SeenEstimate,
} from "./ports";

/** The saved estimate, or the database's refusal as the error. */
function toResult<E extends string>(
  answer: { outcome: "done"; estimate: Estimate } | { outcome: E },
): Result<Estimate, Exclude<E, "done">> {
  return "estimate" in answer ? ok(answer.estimate) : err(answer.outcome as Exclude<E, "done">);
}

export const createEstimate =
  ({ estimates }: { estimates: EstimatesRepo }) =>
  async (
    userId: string,
    input: { businessId: string; jobId: string } & EstimateChanges,
    once: OnceRequest,
  ) => {
    const { businessId, jobId, ...changes } = input;
    return toResult(await estimates.create(userId, { businessId, jobId, changes, ...once }));
  };

export const getJobEstimate =
  ({ estimates }: { estimates: EstimatesRepo }) =>
  async (
    userId: string,
    businessId: string,
    jobId: string,
  ): Promise<Result<Estimate, "not_found">> => {
    const found = await estimates.forJob(userId, businessId, jobId);
    return found ? ok(found) : err("not_found");
  };

export const getEstimate =
  ({ estimates }: { estimates: EstimatesRepo }) =>
  async (
    userId: string,
    businessId: string,
    estimateId: string,
  ): Promise<Result<Estimate, "not_found">> => {
    const found = await estimates.byId(userId, businessId, estimateId);
    return found ? ok(found) : err("not_found");
  };

export const editEstimate =
  ({ estimates }: { estimates: EstimatesRepo }) =>
  async (userId: string, input: SeenEstimate & EstimateChanges) => {
    const { businessId, estimateId, updatedAt, ...changes } = input;
    return toResult(await estimates.edit(userId, { businessId, estimateId, updatedAt, changes }));
  };

interface EmailDeps {
  estimates: EstimatesRepo;
  outbox: Pick<OutboxDeliverer, "deliverDue">;
}

/**
 * EstimateSent was written with the send or resend. Delivers it in the request (deliverDue never
 * throws), then reads the estimate again: a refused email shows at once (B532).
 */
async function afterEmail<E extends string>(
  { estimates, outbox }: EmailDeps,
  userId: string,
  answer: OnceEstimateOutcome<E>,
) {
  if (!("estimate" in answer)) return toResult(answer);
  await outbox.deliverDue(REQUEST_DELIVER_MAX);
  const { businessId, id } = answer.estimate;
  return toResult<E | "not_found" | "job_closed" | "idempotency_key_reused">({
    outcome: "done",
    estimate: (await estimates.byId(userId, businessId, id)) ?? answer.estimate,
  });
}

export const sendEstimate =
  (deps: EmailDeps) => async (userId: string, input: SeenEstimate, once: OnceRequest) => {
    const sent = await deps.estimates.send(userId, { ...input, ...once });
    return afterEmail(deps, userId, sent);
  };

/** Emails it again when its email failed, or went to an address that is not saved any more (B532). */
export const resendEstimate =
  (deps: EmailDeps) =>
  async (userId: string, input: { businessId: string; estimateId: string }, once: OnceRequest) => {
    const resent = await deps.estimates.resend(userId, { ...input, ...once });
    return afterEmail(deps, userId, resent);
  };

export const reviseEstimate =
  ({ estimates }: { estimates: EstimatesRepo }) =>
  async (userId: string, input: { businessId: string; estimateId: string }, once: OnceRequest) =>
    toResult(await estimates.revise(userId, { ...input, ...once }));

/** The owner marks what the customer said by phone, in person or in a message (B385). */
export const decideEstimateByHand =
  ({
    estimates,
    outbox,
  }: {
    estimates: EstimatesRepo;
    outbox: Pick<OutboxDeliverer, "deliverDue">;
  }) =>
  async (
    userId: string,
    input: { businessId: string; estimateId: string } & HandDecision,
    once: OnceRequest,
  ) => {
    const decided = await estimates.decideByHand(userId, { ...input, ...once });
    // EstimateDecided was written with the decision. Deliver it in the request; deliverDue never throws.
    if (decided.outcome === "done") await outbox.deliverDue(REQUEST_DELIVER_MAX);
    return toResult(decided);
  };

/** For the approve page (B333): the customer's decision, with no caller. */
export const decideEstimate =
  ({
    estimates,
    outbox,
  }: {
    estimates: EstimatesRepo;
    outbox: Pick<OutboxDeliverer, "deliverDue">;
  }) =>
  async (
    businessId: string,
    estimateId: string,
    decision: EstimateDecision,
    inbox: string | null,
  ): Promise<DecideEstimateOutcome> => {
    const decided = await estimates.decide(businessId, estimateId, decision, inbox);
    if (decided.outcome === "decided") await outbox.deliverDue(REQUEST_DELIVER_MAX);
    return decided;
  };
