// Estimates (light F16, B332): a job's priced lines, sent to the customer before the work. The
// money, numbers, frozen copy and rights all live in the database functions, so these use cases
// only turn the outcomes into results. Spec: agent-os/specs/2026-12-22-1400-estimates
import { type Estimate, err, ok, type Result } from "@jovi/shared";
import { type OutboxDeliverer, REQUEST_DELIVER_MAX } from "../../../platform/outbox";
import type {
  DecideEstimateOutcome,
  EstimateChanges,
  EstimateDecision,
  EstimatesRepo,
  OnceRequest,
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
  async (userId: string, input: { businessId: string; estimateId: string } & EstimateChanges) => {
    const { businessId, estimateId, ...changes } = input;
    return toResult(await estimates.edit(userId, { businessId, estimateId, changes }));
  };

export const sendEstimate =
  ({
    estimates,
    outbox,
  }: {
    estimates: EstimatesRepo;
    outbox: Pick<OutboxDeliverer, "deliverDue">;
  }) =>
  async (userId: string, input: { businessId: string; estimateId: string }, once: OnceRequest) => {
    const sent = await estimates.send(userId, { ...input, ...once });
    // EstimateSent was written with the send. Deliver it in the request; deliverDue never throws.
    if (sent.outcome === "done") await outbox.deliverDue(REQUEST_DELIVER_MAX);
    return toResult(sent);
  };

export const reviseEstimate =
  ({ estimates }: { estimates: EstimatesRepo }) =>
  async (userId: string, input: { businessId: string; estimateId: string }, once: OnceRequest) =>
    toResult(await estimates.revise(userId, { ...input, ...once }));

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
  ): Promise<DecideEstimateOutcome> => {
    const decided = await estimates.decide(businessId, estimateId, decision);
    if (decided.outcome === "decided") await outbox.deliverDue(REQUEST_DELIVER_MAX);
    return decided;
  };
