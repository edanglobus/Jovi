import { type Calendar, type JobStatus, nowLine, type TimeOff, type TodayTech } from "@jovi/shared";
import { CalendarDay, CalendarWeek, DotLegend } from "@jovi/ui/web";
import { headStatus } from "../../jobs";
import { usePhoneWindow } from "../../ui";
import type { PreviewBlock } from "../assign";
import { dayView, type JobActions, weekView } from "../blocks";
import {
  type CalendarView,
  dayTitle,
  gridHours,
  hourLabel,
  timeLabel,
  weekHeads,
  weekTitle,
} from "../calendar";
import type { CalendarLook } from "../calendar-look";
import type { HeldPicks } from "../hooks/use-list-picks";
import type { SlotActions } from "../slot";
import { CalendarPhoneList } from "./CalendarPhoneList";

/** One status of each word, as a job moves. */
const LEGEND: JobStatus[] = ["new", "accepted", "on_the_way", "arrived", "done", "canceled"];

export type CalendarGridProps = {
  view: CalendarView;
  calendar: Calendar;
  now: Date;
  /** The business's today. */
  today: string;
  techsNow: TodayTech[] | undefined;
  timeOff?: TimeOff[] | undefined;
  preview: PreviewBlock | null;
  actions: JobActions;
  /** The Day's empty half hours. */
  slots: SlotActions;
  onOpenDay: (day: string) => void;
  /** The new look (B932). */
  look?: CalendarLook | undefined;
  /** For the list of a phone's window. */
  picks: HeldPicks;
};

/** The held day by tech, or the week with what each dot means under it. */
export function CalendarGrid(props: CalendarGridProps) {
  const { view, calendar, now, today, actions, slots } = props;
  const { from, timeZone } = calendar;
  const isPhone = usePhoneWindow();
  if (isPhone) {
    const label = view === "day" ? dayTitle(from) : weekTitle(from);
    return (
      <CalendarPhoneList
        {...{ label, calendar, now, actions, timeOff: props.timeOff, picks: props.picks, slots }}
        look={props.look}
      />
    );
  }
  if (view === "day") {
    const hours = gridHours(calendar, now);
    const minute = nowLine(now, from, timeZone);
    return (
      <CalendarDay
        label={dayTitle(from)}
        fromHour={hours.from}
        hours={Array.from({ length: hours.to - hours.from + 1 }, (_, i) =>
          hourLabel(hours.from + i),
        )}
        now={minute === null ? undefined : { minute, label: timeLabel(minute) }}
        columns={dayView(props, actions, slots)}
        isPlain={props.look !== undefined}
        isFull={props.look !== undefined}
      />
    );
  }
  const week = {
    label: weekTitle(from),
    days: weekHeads(from, today).map(({ day, ...head }) => ({
      ...head,
      id: day,
      onOpen: () => props.onOpenDay(day),
    })),
    rows: weekView(props, actions),
  };
  // In the new look each card says its step.
  if (props.look) return <CalendarWeek {...week} isPlain isFull />;
  return (
    <div style={{ display: "grid", gap: "var(--space-xl)" }}>
      <CalendarWeek {...week} />
      <DotLegend items={LEGEND.map((status) => headStatus({ status }))} />
    </div>
  );
}
