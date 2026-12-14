import type { Calendar } from "@jovi/shared";
import { text } from "../../ui";
import {
  type DayColumn,
  dayColumns,
  gridHours,
  hourLabel,
  lanes,
  placeBlock,
  timeLabel,
} from "../calendar";
import { Block } from "./Block";
import { COLUMN_MIN_WIDTH, HEAD_HEIGHT, HOUR_HEIGHT, RAIL_WIDTH } from "./looks";

const cut = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } as const;

function ColumnHead({ column }: { column: DayColumn }) {
  const unassigned = column.techId === null;
  return (
    <div
      style={{
        ...text("headline"),
        display: "flex",
        alignItems: "center",
        gap: "var(--space-sm)",
        blockSize: HEAD_HEIGHT,
        paddingInline: "var(--space-md)",
        boxSizing: "border-box",
        borderBlockEnd: "1px solid var(--color-separator)",
        color: unassigned ? "var(--color-warning)" : "var(--color-ink)",
      }}
    >
      {unassigned ? null : (
        <span
          aria-hidden="true"
          style={{
            ...text("caption"),
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            inlineSize: 24,
            blockSize: 24,
            borderRadius: "var(--radius-full)",
            background: "var(--color-accent-soft)",
            color: "var(--color-accent)",
          }}
        >
          {column.name.slice(0, 1).toUpperCase()}
        </span>
      )}
      <span style={cut}>{column.name}</span>
    </div>
  );
}

/**
 * The day: hour rail, Unassigned then one column per tech, blocks by business time, and the
 * red now line when the day is today in the business time zone. Scrolls sideways with many techs.
 */
export function DayGrid({ calendar, nowMinute }: { calendar: Calendar; nowMinute: number | null }) {
  const { from, to } = gridHours(calendar);
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const bodyHeight = (to - from) * HOUR_HEIGHT;
  const columns = dayColumns(calendar);
  const now =
    nowMinute !== null && nowMinute >= from * 60 && nowMinute <= to * 60 ? nowMinute : null;
  return (
    <div
      style={{
        overflowX: "auto",
        borderRadius: "var(--radius-lg)",
        border: "1px solid var(--color-separator)",
        background: "var(--color-surface)",
      }}
    >
      <div style={{ position: "relative", display: "flex", minInlineSize: "fit-content" }}>
        <div style={{ flexShrink: 0, inlineSize: RAIL_WIDTH, position: "relative" }}>
          <div
            style={{ blockSize: HEAD_HEIGHT, borderBlockEnd: "1px solid var(--color-separator)" }}
          />
          <div style={{ position: "relative", blockSize: bodyHeight + HOUR_HEIGHT / 2 }}>
            {hours.map((hour) => (
              <span
                key={hour}
                style={{
                  ...text("caption"),
                  position: "absolute",
                  insetBlockStart: (hour - from) * HOUR_HEIGHT,
                  insetInlineStart: "var(--space-sm)",
                  color: "var(--color-ink-muted)",
                }}
              >
                {hourLabel(hour)}
              </span>
            ))}
          </div>
        </div>
        {columns.map((column) => {
          const placed = lanes(column.jobs, calendar.from, calendar.timeZone);
          return (
            <div
              key={column.techId ?? "unassigned"}
              data-column={column.name}
              style={{
                flex: 1,
                minInlineSize: COLUMN_MIN_WIDTH,
                borderInlineStart: "1px solid var(--color-separator)",
              }}
            >
              <ColumnHead column={column} />
              <div
                style={{
                  position: "relative",
                  blockSize: bodyHeight + HOUR_HEIGHT / 2,
                  backgroundImage: `repeating-linear-gradient(to bottom, var(--color-separator) 0 1px, transparent 1px ${HOUR_HEIGHT}px)`,
                }}
              >
                {column.jobs.map((job) => (
                  <Block
                    key={job.id}
                    job={job}
                    {...placeBlock(job, calendar.from, calendar.timeZone)}
                    firstHour={from}
                    lane={placed.get(job.id) ?? { lane: 0, of: 1 }}
                  />
                ))}
              </div>
            </div>
          );
        })}
        {now !== null ? (
          <div
            data-now-minute={now}
            style={{
              position: "absolute",
              insetBlockStart: HEAD_HEIGHT + ((now - from * 60) / 60) * HOUR_HEIGHT,
              blockSize: 0,
              insetInlineStart: 0,
              insetInlineEnd: 0,
              display: "flex",
              alignItems: "center",
              pointerEvents: "none",
            }}
          >
            <span
              style={{
                ...text("caption"),
                inlineSize: RAIL_WIDTH,
                paddingInlineStart: "var(--space-xs)",
                boxSizing: "border-box",
                color: "var(--color-danger)",
                background: "var(--color-surface)",
              }}
            >
              {timeLabel(now)}
            </span>
            <span style={{ flex: 1, blockSize: 1, background: "var(--color-danger)" }} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
