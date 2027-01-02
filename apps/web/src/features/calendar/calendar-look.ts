// The calendar in the new look (B932, design/v4/servlex-look/14-web.webp): the seven days over the day, whose
// column is whose, and how far a job is in color. Spec: agent-os/specs/2026-12-28-1400-servlex-look
import { addDays, type Calendar, type CalendarJob, worksAlone } from "@jovi/shared";
import type { CalendarStep, WeekStripDay } from "@jovi/ui/web";
import { t } from "../../i18n";
import { stepCell } from "../jobs";
import { type DayColumn, weekDays, weekHeads } from "./calendar";

/** In the new look; left out on today's page. */
export interface CalendarLook {
  me: string | null;
}

/** The days and the picked one; null: today, also after midnight. */
export type PickedDay = { from: string; day: string } | null;

/** The same days with another one picked, unless that is how the page opens. */
export const pickDay = (from: string, day: string, today: string): PickedDay =>
  from === today && day === today ? null : { from, day };

/** Seven days back or ahead, on the same weekday. */
export const shiftWeek = (
  { from, day }: { from: string; day: string },
  step: -1 | 1,
  today: string,
): PickedDay => pickDay(addDays(from, step * 7), addDays(day, step * 7), today);

/** Nobody was asked yet. A job that waits for an answer is not one of them, as on Today. */
export const needsTech = (job: CalendarJob): boolean => job.status === "new";

/** A canceled job shows, but it is no work. */
export const isWork = ({ status }: CalendarJob): boolean => status !== "canceled";

/** "2 need a tech"; who works alone has jobs that are not taken (B1017). */
export const needWords = (
  count: number,
  techs: Calendar["techs"],
  look: CalendarLook | undefined,
): string =>
  t(look && worksAlone(techs, look.me) ? "calendar.count.notTaken" : "calendar.count.needTech", {
    count,
  });

function dayWords(count: number, needs: string | null, isPast: boolean): string {
  if (needs) return needs;
  if (count > 0) return t("calendar.count.jobs", { count });
  return isPast ? t("calendar.count.none") : t("calendar.strip.free");
}

/** The week line. `week` is undefined while its days are not read: then only the dates show. */
export function stripDays(
  from: string,
  today: string,
  week: Calendar | undefined,
  look?: CalendarLook,
): WeekStripDay[] {
  const read = week?.from === from ? weekDays(week) : [];
  return weekHeads(from, today).map(({ day, weekday, date }, index) => {
    const head = { id: day, weekday, date };
    const jobs = read[index]?.jobs.filter(isWork);
    if (!jobs) return { ...head, tone: "free" };
    const needs = jobs.filter(needsTech).length;
    const busy = jobs.length > 0 ? "busy" : "free";
    return {
      ...head,
      words: dayWords(
        jobs.length,
        needs > 0 ? needWords(needs, week?.techs ?? [], look) : null,
        day < today,
      ),
      tone: needs > 0 ? "needs" : busy,
    };
  });
}

/** "No tech" first, the techs, then "You". Who works alone has "Not taken", and only with a job there. */
export function lookColumns(columns: DayColumn[], { me }: CalendarLook): DayColumn[] {
  const techs = columns.filter(({ techId }) => techId !== null);
  const own = techs.filter(({ techId }) => techId === me);
  const isAlone = own.length > 0 && techs.length === own.length;
  const nobody = t(isAlone ? "day.tile.notTaken" : "calendar.noTech");
  const open = columns
    .filter(({ techId, jobs }) => techId === null && !(isAlone && jobs.length === 0))
    .map((column) => ({ ...column, name: nobody }));
  return [
    ...open,
    ...techs.filter(({ techId }) => techId !== me),
    ...own.map((column) => ({ ...column, name: t("day.you"), fullName: column.name })),
  ];
}

/** The color and words of a job; "25 min late" in place of its step. */
export const stepOf = (job: CalendarJob, now: Date, isAlone: boolean): CalendarStep => ({
  ...stepCell(job, now, isAlone),
  isOver: job.status === "done" || job.status === "canceled",
});
