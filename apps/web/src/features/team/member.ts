// The member drawer's rules and words (B245, design Member drawer, Turn off tech Confirm): the
// share choice, the save body, the confirm's open job lines and action errors. The API decides
// who may change whom; this only asks and shows.
// Spec: agent-os/specs/2026-12-18-1645-web-member-actions
import {
  type Cents,
  DEFAULT_LOCALE,
  formatMoney,
  formatTime,
  type JobListItem,
  type JobStatus,
  type JobsTableRow,
  paidCents,
  type TeamMember,
} from "@jovi/shared";
import { t } from "../../i18n";
import { originalText } from "../jobs";
import { owedText, percentBody, phoneText, type ShareChoice } from "../ui";

/** Statuses a tech holds a job in (as the team list's open jobs count). */
export const OPEN_JOB_STATUSES = [
  "accepted",
  "on_the_way",
  "arrived",
] as const satisfies readonly JobStatus[];

/** "Dani" for Dani Levi, as the design's buttons; the phone for a nameless member. */
export const firstName = (member: Pick<TeamMember, "name" | "phone">): string =>
  member.name?.trim().split(/\s+/)[0] || phoneText(member.phone);

export const shareChoiceOf = (member: TeamMember): ShareChoice =>
  member.techPercent === null
    ? { kind: "default" }
    : { kind: "custom", percent: member.techPercent };

/** Custom picked from the default starts at what the tech gets now. */
export const pickCustom = (member: TeamMember): ShareChoice => ({
  kind: "custom",
  percent: member.techPercent ?? member.percentInUse,
});

export const shareChanged = (member: TeamMember, choice: ShareChoice): boolean =>
  percentBody(choice) !== member.techPercent;

/** The list with one tech's saved share. */
export const withShare = (
  members: TeamMember[],
  userId: string,
  saved: Pick<TeamMember, "techPercent" | "percentInUse">,
): TeamMember[] => members.map((one) => (one.userId === userId ? { ...one, ...saved } : one));

/** The amount with no minus, and who owes whom: below 0 the tech owes the business (B469). */
export function balanceText(cents: number, name: string): { amount: string; who: string } {
  const amount = formatMoney(Math.abs(cents) as Cents);
  if (cents === 0) return { amount, who: t("team.member.settled") };
  return { amount, who: t(cents < 0 ? "team.member.owesYou" : "team.member.youOwe", { name }) };
}

/** The customer, or the job type when there is no name (or no `customer.view`). */
export const todayTitle = (job: JobsTableRow): string => job.customerName ?? job.jobType.name;

/** "1042 · Lockout · 10:30 AM" with its number sign, in the business time zone. */
export const todayLine = (job: JobsTableRow, timeZone: string): string =>
  t("team.member.jobLine", {
    number: job.number,
    type: job.jobType.name,
    when: [formatTime(job.start, { locale: DEFAULT_LOCALE, timeZone }), originalText(job, timeZone)]
      .filter((part) => part !== null)
      .join(" · "),
  });

/** What a done job was paid with its tax, else the quote, else nothing. */
export function todayAmount(job: JobsTableRow): string | undefined {
  if (job.notPaid) return owedText(job.notPaid);
  const cents = job.status === "done" ? paidCents(job) : job.quotedPriceCents;
  return cents === null ? undefined : formatMoney(cents as Cents);
}

/** "#10047 · AC service call · Dec 18, 4:30 PM" in the business time zone. */
export function openJobLine(job: JobListItem, timeZone: string): string {
  const when = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
    .format(new Date(job.start))
    // ICU's narrow no-break space differs by browser; plain spaces read the same everywhere.
    .replace(/\s/g, " ");
  return t("team.member.jobLine", { number: job.number, type: job.jobType.name, when });
}

const ACTION_ERRORS: Record<string, Parameters<typeof t>[0]> = {
  protected_member: "team.member.protected",
  service_unavailable: "team.member.network",
};

/** The drawer's or confirm's short reason for a failed action. */
export const memberErrorText = (code: string): string =>
  t(ACTION_ERRORS[code] ?? "team.member.failed");

const ERASE_ERRORS: Record<string, Parameters<typeof t>[0]> = {
  member_has_started_job: "team.erase.started",
  protected_member: "team.erase.protected",
  service_unavailable: "team.member.network",
};

/** The erase confirm's short reason for a failed erase (B282). */
export const eraseErrorText = (code: string, name: string): string =>
  t(ERASE_ERRORS[code] ?? "team.erase.failed", { name });

/** The same on the page, once Team was refused: with no name, so with fewer reasons (B700). */
export const hiddenEraseErrorText = (code: string): string =>
  t(code === "service_unavailable" ? "team.member.network" : "team.erase.failed");

/** The Erase card shows for a turned off tech when the shown business's actions hold team.erase. */
export const canErase = (member: Pick<TeamMember, "active">, actions: readonly string[]): boolean =>
  !member.active && actions.includes("team.erase");
