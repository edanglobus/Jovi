// The Highlights row above the tiles (design This month): one card per rule-based highlight.
import { t } from "../../../i18n";
import { cardStyle, Icon, text } from "../../ui";
import type { HighlightCard } from "../breakdowns";
import { cardsRow, DrillBox, type Drills, oneLine } from "./BreakdownCard";

/** B266: every highlight card opens its value's jobs (`drills` by kind). */
export function Highlights({ cards, drills = {} }: { cards: HighlightCard[]; drills?: Drills }) {
  if (cards.length === 0) return null;
  return (
    <section aria-label={t("insights.highlights")} style={cardsRow}>
      {cards.map((card) => (
        <DrillBox
          key={card.kind}
          drill={drills[card.kind]}
          style={{
            ...cardStyle,
            flex: "1 1 0",
            minInlineSize: 220,
            flexDirection: "row",
            alignItems: "center",
            gap: "var(--space-md)",
            background: "var(--color-accent-soft)",
          }}
        >
          <span style={{ color: "var(--color-accent)", display: "flex" }}>
            <Icon name="sparkle" />
          </span>
          <div style={{ flex: 1, minInlineSize: 0, display: "flex", flexDirection: "column" }}>
            <span style={{ ...text("headline"), ...oneLine, color: "var(--color-ink)" }}>
              {card.title}
            </span>
            <span style={{ ...text("footnote"), ...oneLine, color: "var(--color-ink-muted)" }}>
              {card.subtitle}
            </span>
          </div>
          {/* The design's chevron: the card opens its jobs (B266). */}
          {drills[card.kind] ? (
            <span style={{ color: "var(--color-ink-muted)", display: "flex" }}>
              <Icon name="chevron-right" size={16} flip />
            </span>
          ) : null}
        </DrillBox>
      ))}
    </section>
  );
}
