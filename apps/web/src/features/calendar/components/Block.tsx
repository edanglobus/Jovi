import type { CalendarJob } from "@jovi/shared";
import { t } from "../../../i18n";
import { text } from "../../ui";
import { statusLook } from "../calendar";
import { HOUR_HEIGHT, looks } from "./looks";

const line = {
  margin: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
} as const;

/** One job on the Day or Week grid: placed by business time, colored by status, side by side when overlapping. */
export function Block({
  job,
  startMinute,
  minutes,
  firstHour,
  lane,
  detail = job.address,
}: {
  job: CalendarJob;
  startMinute: number;
  minutes: number;
  firstHour: number;
  lane: { lane: number; of: number };
  /** The second line: the address (Day) or "Mike · 9:30" (Week). */
  detail?: string;
}) {
  const look = statusLook(job.status);
  const colors = looks[look];
  return (
    <div
      data-job={job.id}
      data-start-minute={startMinute}
      data-minutes={minutes}
      data-look={look}
      style={{
        position: "absolute",
        insetBlockStart: ((startMinute - firstHour * 60) / 60) * HOUR_HEIGHT + 2,
        blockSize: Math.max((minutes / 60) * HOUR_HEIGHT - 4, 18),
        insetInlineStart: `calc(${(lane.lane / lane.of) * 100}% + 4px)`,
        inlineSize: `calc(${100 / lane.of}% - 8px)`,
        boxSizing: "border-box",
        overflow: "hidden",
        paddingBlock: "var(--space-xs)",
        paddingInlineEnd: "var(--space-sm)",
        borderRadius: "var(--radius-sm)",
        background: colors.fill,
        color: colors.ink,
        border: colors.dashed ? `1px dashed ${colors.edge}` : "none",
        paddingInlineStart: "calc(var(--space-sm) + 3px)",
      }}
    >
      {/* The status stripe at the inline start (design). */}
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          insetBlock: 0,
          insetInlineStart: 0,
          inlineSize: 3,
          background: colors.edge,
        }}
      />
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-xs)" }}>
        <p style={{ ...text("subhead"), ...line, flex: 1 }}>{job.jobType.name}</p>
        {job.urgent ? (
          <span
            style={{
              ...text("caption"),
              padding: "0 var(--space-xs)",
              borderRadius: "var(--radius-full)",
              background: "var(--color-danger-soft)",
              color: "var(--color-danger)",
            }}
          >
            {t("calendar.urgent")}
          </span>
        ) : null}
      </div>
      <p style={{ ...text("caption"), ...line, opacity: 0.8 }}>{detail}</p>
    </div>
  );
}
