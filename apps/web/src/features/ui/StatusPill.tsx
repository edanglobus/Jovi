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
  return <Pill label={t(`status.${status}`)} look={LOOK[status]} />;
}

/** A status's text colour, for status words shown without the pill (a drawer's eyebrow). */
export const statusColor = (status: JobStatus): string => LOOK[status].color;

/** Pill tones for other statuses (B102 money: owes you, you owe, settled). */
export const PILL_TONES = {
  warning: LOOK.offered,
  accent: LOOK.accepted,
  success: LOOK.done,
  muted: LOOK.new,
} as const;
export type PillTone = keyof typeof PILL_TONES;

/** The pill look with any words: StatusPill for jobs, a tone for the rest. */
export function Pill({
  label,
  look,
  tone,
}: {
  label: string;
  look?: { background: string; color: string };
  tone?: PillTone;
}) {
  const { background, color } = look ?? PILL_TONES[tone ?? "muted"];
  return (
    <span
      style={{
        ...text("caption"),
        display: "inline-block",
        padding: "var(--space-xs) var(--space-sm)",
        borderRadius: "var(--radius-full)",
        background,
        color,
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </span>
  );
}
