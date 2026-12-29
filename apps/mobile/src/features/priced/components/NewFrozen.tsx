// What was sent, in the new look (B936): the items of an estimate with their tax and note, and what happened.
import { type Estimate, taxPercentText } from "@jovi/shared";
import { GroupCard, type HistoryEvent, HistoryLine, ListRow, PageSection } from "@jovi/ui";
import { t } from "../../../i18n";
import { centsText } from "../priced-view";

type Frozen = Pick<Estimate, "lines" | "taxBasisPoints" | "taxCents" | "note">;

/** The amount over them is their total. */
export function FrozenItems({
  priced: { lines, taxBasisPoints, taxCents, note },
}: {
  priced: Frozen;
}) {
  return (
    <>
      <GroupCard>
        {lines.map(({ text, quantity, unitCents, totalCents }, at) => (
          <ListRow
            // biome-ignore lint/suspicious/noArrayIndexKey: items have no id, and a frozen list keeps its order.
            key={at}
            title={text}
            line={t("priced.times", { quantity, price: centsText(unitCents) })}
            amount={centsText(totalCents)}
          />
        ))}
        {taxCents === 0 ? null : (
          <ListRow
            key="tax"
            title={t("priced.taxRate", { rate: taxPercentText(taxBasisPoints) })}
            amount={centsText(taxCents)}
          />
        )}
      </GroupCard>
      <SentNote note={note} />
    </>
  );
}

export function SentNote({ note }: { note: string | null }) {
  if (!note) return null;
  return (
    <GroupCard>
      <ListRow title={t("priced.note")} line={note} />
    </GroupCard>
  );
}

export function Happened({ events }: { events: readonly HistoryEvent[] }) {
  if (events.length === 0) return null;
  return (
    <PageSection title={t("priced.whatHappened")}>
      <HistoryLine events={events} />
    </PageSection>
  );
}
