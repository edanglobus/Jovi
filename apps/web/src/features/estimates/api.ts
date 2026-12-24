// The estimate's API calls through the web's typed client. A failure throws its error code; a read
// the API refuses answers null, so what was held stops showing at once.
import {
  type ApiResult,
  type CallInput,
  createEstimate,
  decideEstimateByHand,
  type Estimate,
  type EstimateFormBody,
  editEstimate,
  getBusinessDetails,
  getEstimate,
  getJobDetail,
  getJobEstimate,
  isGoneCode,
  type JobDetail,
  resendEstimate,
  reviseEstimate,
  sendEstimate,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";
import type { HeldEstimate } from "./estimates";

const isRefused = <T>(answer: ApiResult<T>): boolean => !answer.ok && isGoneCode(answer.error.code);

/** The job the estimate is for; null when it is gone or not theirs. */
async function readJob(businessId: string, jobId: string): Promise<JobDetail | null> {
  const answer = await getApi().call(getJobDetail, { params: { jobId }, query: { businessId } });
  return isRefused(answer) ? null : valueOrThrow(answer).job;
}

/** The newest version, and the one a draft fixes: that one may be approved meanwhile. */
async function readEstimate(businessId: string, jobId: string): Promise<HeldEstimate | null> {
  const query = { businessId };
  const answer = await getApi().call(getJobEstimate, { params: { jobId }, query });
  if (!answer.ok && answer.error.code === "not_found") return { newest: null, previous: null };
  if (isRefused(answer)) return null;
  const newest = valueOrThrow(answer).estimate;
  if (newest.status !== "draft" || newest.previousVersionId === null) {
    return { newest, previous: null };
  }
  const params = { estimateId: newest.previousVersionId };
  const { estimate } = valueOrThrow(await getApi().call(getEstimate, { params, query }));
  return { newest, previous: estimate };
}

// Contact and note leave memory with the page or drawer.
const NOT_KEPT = { staleTime: 0, gcTime: 0 } as const;

export const jobQuery = (businessId: string, jobId: string) => ({
  queryKey: ["jobs", "estimate-job", businessId, jobId] as const,
  queryFn: () => readJob(businessId, jobId),
  ...NOT_KEPT,
});

/** The page and the drawer's card read the same one. */
export const estimateQuery = (businessId: string, jobId: string) => ({
  queryKey: ["jobs", "estimate", businessId, jobId] as const,
  queryFn: () => readEstimate(businessId, jobId),
  ...NOT_KEPT,
});

/** The rate a new estimate starts with (B487); null: none saved, or not theirs to read. */
async function readTaxRate(businessId: string): Promise<number | null> {
  const answer = await getApi().call(getBusinessDetails, { params: { businessId } });
  return isRefused(answer) ? null : (valueOrThrow(answer).business.taxBasisPoints ?? null);
}

/** Not under "jobs": a job action never changes it. */
export const taxRateQuery = (businessId: string) => ({
  queryKey: ["estimates", "tax-rate", businessId] as const,
  queryFn: () => readTaxRate(businessId),
  ...NOT_KEPT,
});

export const createDraft = async (
  businessId: string,
  jobId: string,
  body: EstimateFormBody,
  idempotencyKey: string,
): Promise<Estimate> =>
  valueOrThrow(
    await getApi().call(createEstimate, {
      params: { jobId },
      body: { businessId, ...body },
      idempotencyKey,
    }),
  ).estimate;

/** What a write is over: the estimate as the person saw it, never as a later read. */
type Seen = Pick<Estimate, "id" | "updatedAt">;

export const editDraft = async (
  businessId: string,
  { id, updatedAt }: Seen,
  body: EstimateFormBody,
): Promise<Estimate> =>
  valueOrThrow(
    await getApi().call(editEstimate, {
      params: { estimateId: id },
      body: { businessId, ...body, updatedAt },
    }),
  ).estimate;

export const sendDraft = async (
  businessId: string,
  { id, updatedAt }: Seen,
  idempotencyKey: string,
): Promise<Estimate> =>
  valueOrThrow(
    await getApi().call(sendEstimate, {
      params: { estimateId: id },
      body: { businessId, updatedAt },
      idempotencyKey,
    }),
  ).estimate;

/** Emails a sent one again; the API sends nothing when its email is already on its way (B532). */
export const resendEmail = async (
  businessId: string,
  estimateId: string,
  idempotencyKey: string,
): Promise<Estimate> =>
  valueOrThrow(
    await getApi().call(resendEstimate, {
      params: { estimateId },
      body: { businessId },
      idempotencyKey,
    }),
  ).estimate;

export const newVersion = async (
  businessId: string,
  estimateId: string,
  idempotencyKey: string,
): Promise<Estimate> =>
  valueOrThrow(
    await getApi().call(reviseEstimate, {
      params: { estimateId },
      body: { businessId },
      idempotencyKey,
    }),
  ).estimate;

export type HandDecision = Omit<CallInput<typeof decideEstimateByHand>["body"], "businessId">;

export const decideByHand = async (
  businessId: string,
  estimateId: string,
  decision: HandDecision,
  idempotencyKey: string,
): Promise<Estimate> =>
  valueOrThrow(
    await getApi().call(decideEstimateByHand, {
      params: { estimateId },
      body: { businessId, ...decision },
      idempotencyKey,
    }),
  ).estimate;
