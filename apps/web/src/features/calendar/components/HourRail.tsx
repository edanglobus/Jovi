import { text } from "../../ui";
import { hourLabel, shortTime } from "../calendar";
import { HEAD_HEIGHT, HOUR_HEIGHT, RAIL_WIDTH } from "./looks";

/** The hour labels left of a grid; the Week puts the now time ("2:40") on it too. */
export function HourRail({
  from,
  hours,
  bodyHeight,
  nowMinute = null,
}: {
  from: number;
  hours: number[];
  bodyHeight: number;
  nowMinute?: number | null;
}) {
  return (
    <div style={{ flexShrink: 0, inlineSize: RAIL_WIDTH, position: "relative" }}>
      <div style={{ blockSize: HEAD_HEIGHT, borderBlockEnd: "1px solid var(--color-separator)" }} />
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
        {nowMinute !== null ? (
          <span
            style={{
              ...text("caption"),
              position: "absolute",
              insetBlockStart: ((nowMinute - from * 60) / 60) * HOUR_HEIGHT,
              insetInlineEnd: "var(--space-sm)",
              transform: "translateY(-50%)",
              color: "var(--color-danger)",
              background: "var(--color-surface)",
            }}
          >
            {shortTime(nowMinute)}
          </span>
        ) : null}
      </div>
    </div>
  );
}
