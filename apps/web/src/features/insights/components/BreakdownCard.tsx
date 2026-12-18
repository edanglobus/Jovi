// The shell the breakdown cards share (design This month): title, subtitle, body, and the bar
// rows and column chart drawn inside them (B191, B247).
import type { CSSProperties, ReactNode } from "react";
import { t } from "../../../i18n";
import { AppLink, Button, cardStyle, text } from "../../ui";
import type { BarRow, Column } from "../breakdowns";
import type { DrillTarget } from "../drill-links";

/** B266: a card's links by its rows' or columns' keys; a key with none stays plain. */
export type Drills = Partial<Record<string, DrillTarget>>;

/** A link to the jobs it counts (B266), or a plain box when the line has no value to ask. */
export function DrillBox({
  drill,
  style,
  children,
}: {
  drill: DrillTarget | undefined;
  style: CSSProperties;
  children: ReactNode;
}) {
  if (!drill) return <div style={style}>{children}</div>;
  return (
    <AppLink
      href={drill.href}
      aria-label={drill.label}
      style={{ ...style, color: "inherit", textDecoration: "none" }}
    >
      {children}
    </AppLink>
  );
}

// Long names and amounts stay on one line, cut with "…" (07 Long content).
export const oneLine: CSSProperties = {
  minInlineSize: 0,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
};

const cardBox: CSSProperties = { ...cardStyle, flex: "1 1 0", minInlineSize: 280 };

export const cardsRow: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: "var(--space-lg)",
};

export function BreakdownCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string | null;
  children: ReactNode;
}) {
  return (
    <section style={{ ...cardBox, gap: "var(--space-md)" }}>
      <div>
        <h2 style={{ ...text("headline"), margin: 0, color: "var(--color-ink)" }}>{title}</h2>
        {subtitle ? (
          <p style={{ ...text("footnote"), margin: 0, color: "var(--color-ink-muted)" }}>
            {subtitle}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** A bar's track and fill; size 0..1. */
export function Bar({ size, title }: { size: number; title?: string }) {
  return (
    <div
      title={title}
      style={{
        blockSize: 8,
        borderRadius: "var(--radius-sm)",
        background: "var(--color-soft)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          blockSize: "100%",
          inlineSize: `${Math.round(size * 100)}%`,
          background: "var(--color-accent)",
        }}
      />
    </div>
  );
}

/** Name and amount on one line, a bar under; one per row (job type, payment, lead source). */
export function BarRows({ rows, drills = {} }: { rows: BarRow[]; drills?: Drills }) {
  return (
    <>
      {rows.map((row) => (
        <DrillBox
          key={row.key}
          drill={drills[row.key]}
          style={{ display: "flex", flexDirection: "column", gap: 4 }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-md)" }}>
            <span style={{ ...text("subhead"), ...oneLine, color: "var(--color-ink)" }}>
              {row.name}
            </span>
            <span style={{ ...text("headline"), ...oneLine, color: "var(--color-ink)" }}>
              {row.amount}
            </span>
          </div>
          <Bar size={row.size} />
        </DrillBox>
      ))}
    </>
  );
}

const COLUMNS_HEIGHT = 120;

/** One upright bar with its label under it; a link to its jobs when it has one (B266). */
export function ColumnBar({
  drill,
  title,
  size,
  accent,
  label,
}: {
  drill: DrillTarget | undefined;
  title: string;
  size: number;
  accent: boolean;
  label: string;
}) {
  return (
    <DrillBox
      drill={drill}
      style={{
        flex: "1 1 0",
        minInlineSize: 0,
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-xs)",
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-end", blockSize: COLUMNS_HEIGHT }}>
        <div
          title={title}
          style={{
            inlineSize: "100%",
            blockSize: `${Math.round(size * 100)}%`,
            borderRadius: "var(--radius-sm)",
            background: accent ? "var(--color-accent)" : "var(--color-soft)",
          }}
        />
      </div>
      <span
        style={{
          ...text("caption"),
          ...oneLine,
          textAlign: "center",
          color: accent ? "var(--color-ink)" : "var(--color-ink-muted)",
        }}
      >
        {label}
      </span>
    </DrillBox>
  );
}

/** Upright bars with a short label under each; the top one in accent (weekday, hour). */
export function ColumnChart({ columns, drills = {} }: { columns: Column[]; drills?: Drills }) {
  return (
    <div style={{ display: "flex", gap: "var(--space-xs)" }}>
      {columns.map((column) => (
        <ColumnBar
          key={column.key}
          drill={drills[column.key]}
          title={column.title}
          size={column.size}
          accent={column.top}
          label={column.label}
        />
      ))}
    </div>
  );
}

/** 07 Loading: three skeleton cards below the tiles. */
export function BreakdownsLoading() {
  return (
    <div style={cardsRow}>
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          data-skeleton="card"
          style={{ ...cardBox, blockSize: 240, background: "var(--color-soft)" }}
        />
      ))}
    </div>
  );
}

/** Failed while the month loaded: one line with Try again in place of the cards. */
export function BreakdownsError({ onRetry }: { onRetry: () => void }) {
  return (
    <div style={{ ...cardBox, flexDirection: "row", alignItems: "center", gap: "var(--space-md)" }}>
      <p style={{ ...text("subhead"), margin: 0, flex: 1, color: "var(--color-ink-muted)" }}>
        {t("insights.breakdownsError")}
      </p>
      <Button variant="ghost" onPress={onRetry}>
        {t("ui.error.retry")}
      </Button>
    </div>
  );
}
