// The words of Team and one tech in the new look (B914, design/v4/servlex-look/8-the-business.webp): where each tech is
// now, who still has to join, and a tech's jobs of today. Who is on the team and what may be done is in team.ts.
import {
  type Board,
  type DayJob,
  type DayTools,
  dayCustomer,
  dayTypeAndPlace,
  inviteDaysLeft,
  isInviteExpired,
  jobMoment,
  ownerDay,
  type PendingInvite,
  STEP_LOOK,
  stepTextKey,
  type TechNow,
  techsNow,
} from "@jovi/shared";
import type { JobRowProps } from "@jovi/ui";
import { t } from "../../i18n";
import { spanText, timeText } from "../job-words";
import type { TechRow, WaitingRow } from "./team";

/** The board of the business, and when it was read: minutes late count from then. */
export type BoardNow = { board: Board; readAt: Date };

/** The read of the board as Today has it, given by the route: the board's door leads back to this feature. */
export type BoardRead = {
  board: Board | undefined;
  state: string;
  readAt: Date;
  refetch: () => void;
};

/** An extra: without the board the team is whole. */
export const boardNow = (read: BoardRead | undefined): BoardNow | null =>
  read?.board ? { board: read.board, readAt: read.readAt } : null;

const tools = ({ readAt }: BoardNow) => ({
  t,
  span: ((since: string) => spanText(since, readAt)) satisfies DayTools["span"],
});

/** A tech's balance in words, given by the route; null until it is read, or for who may not see it. */
export type BalanceOf = ((tech: { techId: string; techName: string | null }) => string) | null;

type RowWords = Pick<JobRowProps, "title" | "avatar" | "line" | "end">;

const jobsOf = (userId: string, now: BoardNow): DayJob[] =>
  ownerDay(now.board, { now: now.readAt, me: userId })
    .steps.flatMap(({ jobs }) => jobs)
    .filter(({ job }) => job.techId === userId);

/** "At Lucy Hale's, 1 more today": who is at work now may still have others to go to. */
function withMore(live: TechNow, userId: string, now: BoardNow): TechNow {
  if (live.step?.color !== "arrived") return live;
  const count = jobsOf(userId, now).filter(({ step }) => step === "accepted").length;
  return count > 0 ? { ...live, line: t("team.look.more", { line: live.line, count }) } : live;
}

/** Everyone on the board, by id; nobody without it. */
export function teamNow(now: BoardNow | null): ReadonlyMap<string, TechNow> {
  if (!now) return new Map();
  const all = techsNow(now.board, now.readAt, tools(now));
  return new Map([...all].map(([id, live]) => [id, withMore(live, id, now)]));
}

/**
 * "Mike Reyes" over "At Lucy Hale's", then the step in its color. With no board the line stays what it is: the phone,
 * or until when they are off. Days off win: the board only knows today.
 */
export function techLook(
  { id, avatar, name, line, isOn }: TechRow,
  now: ReadonlyMap<string, TechNow>,
) {
  const live = isOn ? now.get(id) : undefined;
  const words: RowWords = {
    title: name,
    ...(avatar && { avatar }),
    line: live?.line ?? line ?? undefined,
    ...(live?.step && { end: { top: live.step.words, topColor: live.step.color } }),
  };
  return words;
}

/** "Jordan Lee" over "The link works 8 more days", with Send again. */
export function waitingLook(invite: PendingInvite, { again, spoken }: WaitingRow, now: Date) {
  const isExpired = isInviteExpired(invite, now);
  return {
    title: invite.name,
    line: isExpired
      ? t("team.look.expired")
      : t("team.look.works", { count: inviteDaysLeft(invite, now) }),
    ...(isExpired && { lineColor: "needsTech" as const }),
    action: { label: again ?? t("team.waiting.again"), spoken },
  };
}

function jobLook({ job, step, late }: DayJob, now: BoardNow) {
  const { span } = tools(now);
  return {
    id: job.id,
    job,
    words: {
      title: dayCustomer(job),
      line: dayTypeAndPlace(job),
      end: {
        ...(job.scheduledAt && { top: timeText(job.scheduledAt, now.board.timeZone) }),
        ...(late
          ? { under: t("day.lateBy", { time: span(late.since) }), underColor: "late" as const }
          : { under: t(stepTextKey(step)), underColor: STEP_LOOK[step].color }),
      },
    } satisfies RowWords,
  };
}

const TECH_TABS = ["jobs", "money", "daysOff", "more"] as const;
export type TechTab = (typeof TECH_TABS)[number];

/** The parts of one tech's page the person may see. */
export const techTabs = (sees: { jobs: boolean; daysOff: boolean }): TechTab[] =>
  TECH_TABS.filter((tab) => (tab !== "jobs" || sees.jobs) && (tab !== "daysOff" || sees.daysOff));

const isDone = ({ step }: DayJob) => step === "done";

/** The jobs of one tech that Today has: what is open, by its time, then what is done. */
export const techJobs = (userId: string, now: BoardNow) =>
  jobsOf(userId, now)
    .sort(
      (one, other) =>
        Number(isDone(one)) - Number(isDone(other)) || jobMoment(one.job) - jobMoment(other.job),
    )
    .map((one) => jobLook(one, now));
