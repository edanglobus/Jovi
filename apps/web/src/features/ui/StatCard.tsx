import type { CSSProperties } from "react";
import { text } from "./styles";

// Card look of owner pages (design web 01): white card, thin border, round corners.
export const cardStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--space-xs)",
  padding: "var(--space-lg)",
  borderRadius: "var(--radius-md)",
  border: "1px solid var(--color-separator)",
  background: "var(--color-surface)",
};

/** Against last month: good news is green, bad news red, no news grey. */
export type StatChange = { text: string; news: "good" | "bad" | "none" };

const NEWS_COLOR: Record<StatChange["news"], string> = {
  good: "var(--color-success)",
  bad: "var(--color-danger)",
  none: "var(--color-ink-muted)",
};

// Long values stay on one line, cut with "…" (07 Long content).
const oneLine: CSSProperties = {
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
};

/** One stat card (design web 01): label, big value, optional line and change line under it. */
export function StatCard({
  label,
  value,
  line,
  change,
}: {
  label: string;
  value: string;
  line?: string;
  change?: StatChange | null;
}) {
  return (
    <section style={{ ...cardStyle, flex: "1 1 0", minInlineSize: 180 }}>
      <p style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>{label}</p>
      <p data-money style={{ ...text("title1"), ...oneLine, margin: 0, color: "var(--color-ink)" }}>
        {value}
      </p>
      {line ? (
        <p style={{ ...text("footnote"), margin: 0, color: "var(--color-ink-muted)" }}>{line}</p>
      ) : null}
      {change ? (
        <p style={{ ...text("footnote"), margin: 0, color: NEWS_COLOR[change.news] }}>
          {change.text}
        </p>
      ) : null}
    </section>
  );
}
