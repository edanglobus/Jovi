import type { Calendar, CalendarJob } from "@jovi/shared";
import type { ReactNode } from "react";
import { text } from "../../ui";
import {
  lanes,
  placeBlock,
  type WeekHead,
  weekBlockLine,
  weekDays,
  weekHeads,
  weekHours,
} from "../calendar";
import { Block } from "./Block";
import { HourRail } from "./HourRail";
import { HEAD_HEIGHT, HOUR_HEIGHT, WEEK_COLUMN_MIN_WIDTH } from "./looks";

function DayHead({ head, onOpen }: { head: WeekHead; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={head.today ? "date" : undefined}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        justifyContent: "center",
        inlineSize: "100%",
        blockSize: HEAD_HEIGHT,
        paddingInline: "var(--space-md)",
        boxSizing: "border-box",
        border: "none",
        borderBlockEnd: "1px solid var(--color-separator)",
        background: "transparent",
        color: "var(--color-ink)",
        cursor: "pointer",
      }}
    >
      <span style={{ ...text("caption"), color: "var(--color-ink-muted)" }}>{head.weekday}</span>
      <span
        style={{
          ...text("headline"),
          ...(head.today
            ? {
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                inlineSize: "var(--space-xxl)",
                blockSize: "var(--space-xxl)",
                borderRadius: "var(--radius-full)",
                background: "var(--color-ink)",
                color: "var(--color-surface)",
              }
            : {}),
        }}
      >
        {head.date}
      </span>
    </button>
  );
}

/**
 * Monday to Sunday: hour rail, a column per day, each day's jobs by the business day they start
 * on (side by side per day), and the now line in today's column. A day head opens that day.
 */
export function WeekGrid({
  calendar,
  today,
  nowMinute,
  onOpenDay,
  opener,
  children,
}: {
  calendar: Calendar;
  /** Business today, `yyyy-mm-dd`. */
  today: string;
  /** Minutes since the business midnight of today, or null when today is not in this week. */
  nowMinute: number | null;
  onOpenDay: (day: string) => void;
  /** What a press on a job's block does, or undefined when it does nothing. */
  opener?: (job: CalendarJob) => (() => void) | undefined;
  /** Laid over the grid (the empty week card). */
  children?: ReactNode;
}) {
  const { from, to } = weekHours(calendar);
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const bodyHeight = (to - from) * HOUR_HEIGHT;
  const heads = weekHeads(calendar.from, today);
  const days = weekDays({ ...calendar, days: 7 });
  const now =
    nowMinute !== null && nowMinute >= from * 60 && nowMinute <= to * 60 ? nowMinute : null;
  return (
    <div
      style={{
        position: "relative",
        overflowX: "auto",
        borderRadius: "var(--radius-lg)",
        border: "1px solid var(--color-separator)",
        background: "var(--color-surface)",
      }}
    >
      <div style={{ display: "flex", minInlineSize: "fit-content" }}>
        <HourRail from={from} hours={hours} bodyHeight={bodyHeight} nowMinute={now} />
        {days.map(({ day, jobs }, i) => {
          const placed = lanes(jobs, day, calendar.timeZone);
          const head = heads[i] as WeekHead;
          return (
            <div
              key={day}
              data-day={day}
              style={{
                flex: 1,
                minInlineSize: WEEK_COLUMN_MIN_WIDTH,
                borderInlineStart: "1px solid var(--color-separator)",
              }}
            >
              <DayHead head={head} onOpen={() => onOpenDay(day)} />
              <div
                style={{
                  position: "relative",
                  blockSize: bodyHeight + HOUR_HEIGHT / 2,
                  backgroundImage: `repeating-linear-gradient(to bottom, var(--color-separator) 0 1px, transparent 1px ${HOUR_HEIGHT}px)`,
                }}
              >
                {jobs.map((job) => (
                  <Block
                    key={job.id}
                    job={job}
                    {...placeBlock(job, day, calendar.timeZone)}
                    firstHour={from}
                    lane={placed.get(job.id) ?? { lane: 0, of: 1 }}
                    detail={weekBlockLine(calendar, job)}
                    onOpen={opener?.(job)}
                  />
                ))}
                {head.today && now !== null ? (
                  <div
                    data-now-minute={now}
                    style={{
                      position: "absolute",
                      insetBlockStart: ((now - from * 60) / 60) * HOUR_HEIGHT,
                      insetInline: 0,
                      blockSize: 1,
                      background: "var(--color-danger)",
                      pointerEvents: "none",
                    }}
                  />
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      {children}
    </div>
  );
}
