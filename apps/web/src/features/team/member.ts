// The member drawer's rules and words (B245, design Member drawer, Turn off tech Confirm): the
// share choice, the save body, the confirm's open job lines and action errors. The API decides
// who may change whom; this only asks and shows.
// Spec: agent-os/specs/2026-12-18-1645-web-member-actions
import { DEFAULT_LOCALE, type JobListItem, type JobStatus, type TeamMember } from "@jovi/shared";
import { t } from "../../i18n";
import { phoneText } from "../ui";

/** Follow the business default, or a whole percent of the tech's own. */
export type ShareChoice = { kind: "default" } | { kind: "custom"; percent: number };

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

/** What Save sends: a whole percent, or null to follow the default. */
export const percentBody = (choice: ShareChoice): number | null =>
  choice.kind === "default" ? null : choice.percent;

export const shareChanged = (member: TeamMember, choice: ShareChoice): boolean =>
  percentBody(choice) !== member.techPercent;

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

/** The Erase card shows for a turned off tech when the shown business's actions hold team.erase. */
export const canErase = (member: Pick<TeamMember, "active">, actions: readonly string[]): boolean =>
  !member.active && actions.includes("team.erase");
