// The Highlights card above the numbers: a row per rule-based highlight, in the API's order.
import { ButtonLink, GroupCard, ListRow } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLink } from "../../ui";
import type { HighlightCard } from "../breakdowns";
import type { Drills } from "../drill-links";

/** B266: every highlight opens its value's jobs (`drills` by kind). */
export function Highlights({ cards, drills = {} }: { cards: HighlightCard[]; drills?: Drills }) {
  if (cards.length === 0) return null;
  const label = t("insights.seeJobs");
  return (
    <GroupCard title={t("insights.highlights")}>
      {cards.map((card) => {
        const drill = drills[card.kind];
        return (
          <ListRow
            key={card.kind}
            title={card.title}
            line={card.subtitle}
            end={
              drill ? (
                <ButtonLink
                  href={drill.href}
                  variant="tertiary"
                  size="sm"
                  aria-label={drill.label}
                  render={<AppLink href={drill.href}>{label}</AppLink>}
                >
                  {label}
                </ButtonLink>
              ) : null
            }
          />
        );
      })}
    </GroupCard>
  );
}
