import { text } from "../../ui";
import type { PreviewBlock as Preview } from "../assign";
import { HOUR_HEIGHT } from "./looks";

const line = {
  margin: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
} as const;

/** Where the job lands in the picked tech's Day column: dashed, never a job block (no `data-job`). */
export function PreviewBlock({ preview, firstHour }: { preview: Preview; firstHour: number }) {
  return (
    <div
      data-preview=""
      data-start-minute={preview.startMinute}
      data-minutes={preview.minutes}
      aria-hidden="true"
      style={{
        position: "absolute",
        insetBlockStart: ((preview.startMinute - firstHour * 60) / 60) * HOUR_HEIGHT + 2,
        blockSize: Math.max((preview.minutes / 60) * HOUR_HEIGHT - 4, 18),
        insetInline: 4,
        boxSizing: "border-box",
        overflow: "hidden",
        paddingBlock: "var(--space-xs)",
        paddingInline: "var(--space-sm)",
        borderRadius: "var(--radius-sm)",
        border: "1px dashed var(--color-accent)",
        background: "var(--color-accent-soft)",
        color: "var(--color-accent)",
        pointerEvents: "none",
      }}
    >
      <p style={{ ...text("subhead"), ...line }}>{preview.title}</p>
      <p style={{ ...text("caption"), ...line }}>{preview.detail}</p>
    </div>
  );
}
