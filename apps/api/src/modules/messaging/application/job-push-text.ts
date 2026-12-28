// The words of a push about a job, shown on a locked phone (B886): the line says which job, and the title
// who did it when a tech did. Never the customer, the street or an amount.
// Specs: agent-os/specs/2026-12-27-2050-notice-facts, 2026-12-27-2000-little-things
import { listedJobWords, type NotificationCategory } from "@jovi/shared";
import type { JobFacts } from "./ports";

/** The same English as notifications.named.* in the apps' en.ts. The other kinds keep their usual title. */
const named: Partial<Record<NotificationCategory, (name: string) => string>> = {
  job_taken: (name) => `${name} took the job`,
  job_handed_back: (name) => `${name} gave a job back`,
  fix_requested: (name) => `${name} asked you to check a job`,
  job_closed: (name) => `${name} finished a job`,
  job_stuck: (name) => `${name} has been on the way for an hour`,
  job_added: (name) => `${name} added a job`,
};

/** As a row of the apps' lists: "Rekey · Austin · Dec 28, 4:00 PM · Urgent", then the tech's name when the title doesn't say it. */
export function jobPushText(
  job: JobFacts,
  category: NotificationCategory,
): { title?: string; body: string } {
  const look = { locale: "en-US", timeZone: job.timeZone, urgentWord: "Urgent" };
  const words = listedJobWords({ jobTitle: job.jobType, job, category }, look);
  const name = job.techFirstName;
  const title = name ? named[category]?.(name) : undefined;
  if (title) return { title, body: words.join(" · ") };
  return { body: [...words, ...(name ? [name] : [])].join(" · ") };
}
