// What the estimate page and card read (B485). A 403 or 404 is the answer null, never the query's error:
// TanStack Query keeps the last data under an error, so names and notes would come back.
// Spec: agent-os/specs/2026-12-24-0643-phone-estimates
import {
  type ApiClient,
  type ApiResult,
  estimateCalls,
  getBusinessTaxRate,
  getCustomer,
  getJobDetail,
  getJobWork,
  isGoneCode,
  type JobDetail,
  type JobStatus,
  type JobWork,
  valueOrThrow,
} from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";

export type Call = ApiClient["call"];
/** The person is in every key: another one on this phone must not see what the first one read. */
export type EstimateIds = { userId: string; businessId: string; jobId: string };

/** The job as far as this page shows it, from the owner's read or the tech's. */
export interface EstimateJob {
  status: JobStatus;
  typeName: string;
  customerId: string | null;
  customerName: string | null;
  address: string | null;
}

/** Read again each time, and gone from memory with the page. */
const FRESH = { staleTime: 0, gcTime: 0 } as const;

/** What is `held` of an answer; null when the API refuses it. */
const orNull = <T, Held>(answer: ApiResult<T>, held: (value: T) => Held): Held | null =>
  !answer.ok && isGoneCode(answer.error.code) ? null : held(valueOrThrow(answer));

/** Every read of one job's page starts with this key. */
export const pageKey = ({ userId, businessId, jobId }: EstimateIds) =>
  ["estimate", userId, businessId, jobId] as const;

/** The page and the card read the same one. */
export const estimateOptions = (call: Call, ids: EstimateIds) =>
  queryOptions({
    queryKey: [...pageKey(ids), "held"],
    queryFn: () => estimateCalls({ call }, ids.businessId).readEstimate(ids.jobId),
    ...FRESH,
  });

const jobOfDetail = ({ job }: { job: JobDetail }): EstimateJob => ({
  status: job.status,
  typeName: job.jobType.name,
  customerId: job.customer?.id ?? null,
  customerName: job.customer?.name ?? null,
  address: job.customer?.address ?? null,
});

const jobOfWork = ({ job, jobType, customer }: JobWork): EstimateJob => ({
  status: job.status,
  typeName: jobType.name,
  // No way to the customer's email: a tech doesn't see a saved one (B124).
  customerId: null,
  customerName: customer.name,
  address: job.address,
});

/** `seesAll`: with `job.view_all`; a tech reads their own active job. */
export const jobOptions = (call: Call, ids: EstimateIds, seesAll: boolean) =>
  queryOptions({
    queryKey: [...pageKey(ids), "job", seesAll],
    queryFn: () => {
      const input = { params: { jobId: ids.jobId }, query: { businessId: ids.businessId } };
      return seesAll
        ? call(getJobDetail, input).then((answer) => orNull(answer, jobOfDetail))
        : call(getJobWork, input).then((answer) => orNull(answer, jobOfWork));
    },
    ...FRESH,
  });

/** The customer's email; null: none, or not theirs to see. */
export const emailOptions = (call: Call, ids: EstimateIds, customerId: string) =>
  queryOptions({
    queryKey: [...pageKey(ids), "email", customerId],
    queryFn: () =>
      call(getCustomer, { params: { customerId }, query: { businessId: ids.businessId } }).then(
        (answer) => orNull(answer, ({ customer }) => customer.email),
      ),
    ...FRESH,
  });

/** The rate a new estimate starts with (B597); null: none saved, or not theirs to read. */
export const rateOptions = (call: Call, ids: EstimateIds) =>
  queryOptions({
    queryKey: [...pageKey(ids), "rate"],
    queryFn: () =>
      call(getBusinessTaxRate, { params: { businessId: ids.businessId } }).then((answer) =>
        orNull(answer, ({ taxBasisPoints }) => taxBasisPoints),
      ),
    ...FRESH,
  });
