// A list has no customer's number, as it is read every few seconds: a press on Call reads its one job first.
import { callUrl, getJobDetail } from "@jovi/shared";
import { api, valueOrThrow } from "../auth";

async function jobOf(jobId: string, businessId: string) {
  const answer = await api.call(getJobDetail, { params: { jobId }, query: { businessId } });
  return valueOrThrow(answer).job;
}

const urlOf = (phone: string | null | undefined) => (phone ? callUrl(phone) : null);

/** Null: no number is saved. Throws when the job can't be read. */
export const customerCallUrl = async (jobId: string, businessId: string): Promise<string | null> =>
  urlOf((await jobOf(jobId, businessId)).customer?.phone);

/** The same for the tech who has the job. */
export const techCallUrl = async (jobId: string, businessId: string): Promise<string | null> =>
  urlOf((await jobOf(jobId, businessId)).techPhone);
