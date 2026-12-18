import type { CSSProperties } from "react";
import { cardStyle, type StatChange, text } from "../../ui";
import type { CompareCard as Card, CompareRow } from "../compare";

const NEWS_COLOR: Record<StatChange["news"], string> = {
  good: "var(--color-success)",
  bad: "var(--color-danger)",
  none: "var(--color-ink)",
};

// Long values stay on one line, cut with "…" (07 Long content).
const oneLine: CSSProperties = {
  minInlineSize: 0,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
};

const cardBox: CSSProperties = { ...cardStyle, flex: "1 1 0", minInlineSize: 240 };

/** One compare card (design Compare periods): month title, subtitle, five lines. */
export function CompareCard({ card }: { card: Card<CompareRow & { news?: StatChange["news"] }> }) {
  return (
    <section style={cardBox}>
      <h2 style={{ ...text("headline"), margin: 0, color: "var(--color-ink)" }}>{card.title}</h2>
      {card.subtitle ? (
        <p style={{ ...text("footnote"), margin: 0, color: "var(--color-ink-muted)" }}>
          {card.subtitle}
        </p>
      ) : null}
      <dl style={{ margin: 0 }}>
        {card.rows.map((row) => (
          <div
            key={row.key}
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: "var(--space-md)",
              paddingBlock: "var(--space-md)",
              borderBlockEnd: "1px solid var(--color-separator)",
            }}
          >
            <dt style={{ ...text("subhead"), color: "var(--color-ink-muted)" }}>{row.label}</dt>
            <dd
              style={{
                ...text("headline"),
                ...oneLine,
                margin: 0,
                color: NEWS_COLOR[row.news ?? "none"],
              }}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** 07 Loading: three skeleton cards. */
export function CompareCardLoading() {
  return (
    <div
      data-skeleton="card"
      style={{ ...cardBox, blockSize: 320, background: "var(--color-soft)" }}
    />
  );
}
