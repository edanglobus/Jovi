// The shell the three breakdown cards share (design This month): title, subtitle, body.
import type { CSSProperties, ReactNode } from "react";
import { t } from "../../../i18n";
import { Button, cardStyle, text } from "../../ui";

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
