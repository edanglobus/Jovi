// The top of the tech's job page (B378): the four steps and the line under the job type.
import { type DateFormat, type JobStatus, type JobWork, typedPhone } from "@jovi/shared";
import { t } from "../../i18n";
import { lengthText } from "../job-time";
import { whenText } from "./when";

const STEPS = ["accepted", "on_the_way", "arrived", "done"] as const;

export interface JobSteps {
  /** The one line a screen reader hears. */
  label: string;
  names: string[];
  /** Counted from 1. */
  current: number;
}

/** Null for a status the tech's page has no step for. */
export function jobSteps(status: JobStatus): JobSteps | null {
  const names = STEPS.map((step) => t(`status.${step}`));
  const at = STEPS.findIndex((step) => step === status);
  const name = names[at];
  if (name === undefined) return null;
  const current = at + 1;
  return {
    label: t("techJob.step", { step: current, total: names.length, status: name }),
    names,
    current,
  };
}

/** "Sarah Miller · Today 10:30 AM, about 1 hour". No time: only who. No name: the phone number. */
export function headLine({ job, customer }: JobWork, zone: DateFormat, now: Date): string {
  const who = customer.name ?? (customer.phone && typedPhone(customer.phone));
  if (job.scheduledAt === null) return who;
  return t("techJob.headLine", {
    customer: who,
    when: whenText(job.scheduledAt, zone, now),
    length: lengthText(job.durationMinutes),
  });
}
