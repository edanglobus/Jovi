// The text the owner sends with a job's link, from their own phone (B653). Never the customer, the
// street, the price or the share.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b653.md
import { addDays, DEFAULT_LOCALE, formatDay, formatTime, todayIn } from "@jovi/shared";

export interface LinkFacts {
  jobType: string;
  /** Null when the address was typed by hand: it could hold the street. */
  city: string | null;
  postalCode: string | null;
  /** Null: now. */
  startsAt: Date | null;
  timeZone: string;
}

/** "car key" in a sentence, but "BMW key" as it is. */
const inSentence = (jobType: string) =>
  /^\p{Lu}\p{Ll}/u.test(jobType) ? jobType.charAt(0).toLowerCase() + jobType.slice(1) : jobType;

/** The job's day and time in the business's time zone. Null: now. */
export function startOf(
  { startsAt, timeZone }: Pick<LinkFacts, "startsAt" | "timeZone">,
  now: Date,
) {
  if (!startsAt) return null;
  const day = todayIn(startsAt, timeZone);
  const today = todayIn(now, timeZone);
  const near: "today" | "tomorrow" | null =
    day === today ? "today" : day === addDays(today, 1) ? "tomorrow" : null;
  return {
    near,
    date: formatDay(day, DEFAULT_LOCALE),
    time: formatTime(startsAt, { locale: DEFAULT_LOCALE, timeZone }),
  };
}

function timeWords(facts: LinkFacts, now: Date): string {
  const start = startOf(facts, now);
  return start ? `${start.near ?? `on ${start.date}`} at ${start.time}` : "now";
}

/** `taken`: they have the job already, so the link only opens it. `isOpen`: for anyone (B663). */
export function linkMessage(
  facts: LinkFacts & { url: string; taken?: boolean; isOpen?: boolean },
  now: Date,
): string {
  const place = [facts.city, facts.postalCode].filter(Boolean).join(" ");
  const job = [inSentence(facts.jobType), place, timeWords(facts, now)].filter(Boolean).join(", ");
  if (facts.isOpen) return `Hi, I have an open job: ${job}.\n\nWant it? Ask here:\n${facts.url}`;
  return facts.taken
    ? `Hi, here is your new link for the job: ${job}.\n\nOpen it here:\n${facts.url}`
    : `Hi, I have a job for you: ${job}.\n\nSee it and accept here:\n${facts.url}`;
}
