// Money card: what was collected, parts by payer, and both sides. Words in ../past-job.ts.
import { Button, FormNote, GroupCard, MoneyLines, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { ReadNote } from "../../shell";
import type { MoneyCard as Card, MoneyRow } from "../past-job";

/** What is left to do with its money: mark it paid (B933), or fix the amount. */
export interface ClosedAction {
  label: string;
  isMain: boolean;
  onPress: () => void;
}

export const ActionButton = ({ action: { label, isMain, onPress } }: { action: ClosedAction }) => (
  <Button variant={isMain ? "primary" : "secondary"} onPress={onPress}>
    {label}
  </Button>
);

const Rows = ({ rows }: { rows: readonly MoneyRow[] }) => (
  <MoneyLines
    lines={rows.map(({ label, value }, at) => ({
      // Two parts rows read the same when the tech and the business share a name.
      key: `${at} ${label}`,
      label,
      amount: value,
      look: at === rows.length - 1 ? "neutral" : "quiet",
    }))}
  />
);

export function MoneyCard({
  card,
  onRetry,
  action,
}: {
  card: Card;
  onRetry: () => void;
  action: ClosedAction | null;
}) {
  if (card.kind === "loading") {
    return <GroupCard title={t("pastJob.money.title")} note={card.message} />;
  }
  if (card.kind === "failed") {
    return (
      <GroupCard title={t("pastJob.money.title")}>
        <View style={styles.room}>
          <ReadNote text={card.message} retry={{ label: card.retry, onPress: onRetry }} />
        </View>
      </GroupCard>
    );
  }
  return (
    <GroupCard title={card.title} line={card.told}>
      <View style={styles.room}>
        {card.lined ? (
          <>
            <Rows rows={card.lined.paid} />
            <FormNote>{t("jobPage.split.title")}</FormNote>
            <Rows rows={card.lined.split} />
            {card.lined.note ? <FormNote>{card.lined.note}</FormNote> : null}
          </>
        ) : (
          <Rows rows={card.rows} />
        )}
        {action ? <ActionButton action={action} /> : null}
      </View>
    </GroupCard>
  );
}

const styles = StyleSheet.create({ room: { gap: space.lg, padding: space.lg } });
