// The estimate's API calls through the web's typed client. A failure throws its error code; a read
// the API refuses answers null, so what was held stops showing at once.
import {
  type ApiResult,
  estimateCalls,
  getBusinessDetails,
  getJobDetail,
  isGoneCode,
  type JobDetail,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";

const isRefused = <T>(answer: ApiResult<T>): boolean => !answer.ok && isGoneCode(answer.error.code);

/** The job the estimate is for; null when it is gone or not theirs. */
async function readJob(businessId: string, jobId: string): Promise<JobDetail | null> {
  const answer = await getApi().call(getJobDetail, { params: { jobId }, query: { businessId } });
  return isRefused(answer) ? null : valueOrThrow(answer).job;
}

/** The estimate's reads and writes in this business. */
export const callsOf = (businessId: string) => estimateCalls(getApi(), businessId);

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
  queryFn: () => callsOf(businessId).readEstimate(jobId),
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
