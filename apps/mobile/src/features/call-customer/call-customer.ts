// A list has no customer's number, as it is read every few seconds: a press on Call reads its one job first.
import { callUrl, getJobDetail } from "@jovi/shared";
import { api, valueOrThrow } from "../auth";

/** Null: no number is saved. Throws when the job can't be read. */
export async function customerCallUrl(jobId: string, businessId: string): Promise<string | null> {
  const answer = await api.call(getJobDetail, { params: { jobId }, query: { businessId } });
  const phone = valueOrThrow(answer).job.customer?.phone;
  return phone ? callUrl(phone) : null;
}
