// The top of the tech's job page (B378): the customer and the line under them.
import { type DateFormat, type JobWork, saidLength, typedPhone } from "@jovi/shared";
import { t } from "../../i18n";
import { lengthText } from "../job-time";
import { whenText } from "./when";

/** Who to ask for at the door. No name: the phone number, and then the job type. */
export const headTitle = ({ customer, jobType }: JobWork): string =>
  customer.name || (customer.phone && typedPhone(customer.phone)) || jobType.name;

/** "House lockout, Today 10:30 AM", and ", about 1 hour" when somebody set a length (B1024). No time: only the job type. */
export function headLine({ job, jobType }: JobWork, zone: DateFormat, now: Date): string {
  if (job.scheduledAt === null) return jobType.name;
  const words = { jobType: jobType.name, when: whenText(job.scheduledAt, zone, now) };
  const said = saidLength(job.durationMinutes, jobType.durationMinutes);
  return said === null
    ? t("techJob.headLine", words)
    : t("techJob.headLineLength", { ...words, length: lengthText(said) });
}
