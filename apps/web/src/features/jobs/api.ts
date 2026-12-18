// The jobs table's API calls through the web's typed client. A failure throws its error code.
import {
  correctJobAmount,
  getJobDetail,
  type JobSearch,
  previewJobCorrection,
  searchJobs,
} from "@jovi/shared";
import { getApi } from "../../api";
import { valueOrThrow } from "../../api-failure";

/** One page of the search (POST, so the search text stays out of URLs and logs). */
export const readJobs = async (body: JobSearch) =>
  valueOrThrow(await getApi().call(searchJobs, { body }));

/** One job as the owner sees it: contact (with customer.view) and timeline (B157). */
export const readJobDetail = async (businessId: string, jobId: string) =>
  valueOrThrow(await getApi().call(getJobDetail, { params: { jobId }, query: { businessId } })).job;

/** A done job's saved money and the split for a new amount (B240). Writes nothing. */
export const readCorrectionPreview = async (
  businessId: string,
  jobId: string,
  amountCents: number | null,
) =>
  valueOrThrow(
    await getApi().call(previewJobCorrection, {
      params: { jobId },
      query: amountCents === null ? { businessId } : { businessId, amountCents },
    }),
  ).preview;

/** The owner's correction (B240): one Idempotency-Key per typed amount, so Try again is safe. */
export const saveCorrection = async (
  businessId: string,
  jobId: string,
  amountCents: number,
  idempotencyKey: string,
) =>
  valueOrThrow(
    await getApi().call(correctJobAmount, {
      params: { jobId },
      body: { businessId, amountCents },
      idempotencyKey,
    }),
  );
