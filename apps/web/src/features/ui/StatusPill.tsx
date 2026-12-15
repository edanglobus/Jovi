import type { JobStatus } from "@jovi/shared";
import { t } from "../../i18n";
import { text } from "./styles";

// Pill colors by status (design web 01 table, 03 jobs list): waiting warm, moving accent, done green.
const LOOK: Record<JobStatus, { background: string; color: string }> = {
  new: { background: "var(--color-soft)", color: "var(--color-ink-muted)" },
  offered: { background: "var(--color-warning-soft)", color: "var(--color-warning)" },
  accepted: { background: "var(--color-accent-soft)", color: "var(--color-accent)" },
  on_the_way: { background: "var(--color-accent-soft)", color: "var(--color-accent)" },
  arrived: { background: "var(--color-accent-soft)", color: "var(--color-accent)" },
  done: { background: "var(--color-success-soft)", color: "var(--color-success)" },
  canceled: { background: "var(--color-soft)", color: "var(--color-ink-muted)" },
};

/** A job status in glossary words, the same on every page. */
export function StatusPill({ status }: { status: JobStatus }) {
  const look = LOOK[status];
  return (
    <span
      style={{
        ...text("caption"),
        display: "inline-block",
        padding: "var(--space-xs) var(--space-sm)",
        borderRadius: "var(--radius-full)",
        background: look.background,
        color: look.color,
        whiteSpace: "nowrap",
      }}
    >
      {t(`status.${status}`)}
    </span>
  );
}
