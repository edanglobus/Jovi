import { GroupCard, ListRow } from "@jovi/ui/web";
import type { CompareCard as Card, CompareRow } from "../compare";
import { newsTone, type StatChange } from "../insights";

/** One compare card (design Compare periods): month title, subtitle, five numbers. */
export function CompareCard({ card }: { card: Card<CompareRow & { news?: StatChange["news"] }> }) {
  return (
    <GroupCard title={card.title} line={card.subtitle}>
      {card.rows.map((row) => {
        const amountTone = newsTone(row.news);
        return (
          <ListRow
            key={row.key}
            title={row.label}
            amount={row.value}
            {...(amountTone && { amountTone })}
          />
        );
      })}
    </GroupCard>
  );
}
