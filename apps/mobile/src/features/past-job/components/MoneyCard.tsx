// Money card: what was collected, parts by payer, and both sides. Words in ../past-job.ts.
import { Button, GroupCard, MoneyLines, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { ReadNote } from "../../shell";
import type { MoneyCard as Card } from "../past-job";

export function MoneyCard({
  card,
  onRetry,
  onFix,
}: {
  card: Card;
  onRetry: () => void;
  /** null: this person can't change a closed job's amount. */
  onFix: (() => void) | null;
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
        <MoneyLines
          lines={card.rows.map(({ label, value }, at) => ({
            // Two parts rows read the same when the tech and the business share a name.
            key: `${at} ${label}`,
            label,
            amount: value,
            look: at === card.rows.length - 1 ? "neutral" : "quiet",
          }))}
        />
        {onFix ? (
          <Button variant="secondary" onPress={onFix}>
            {t("pastJob.fix")}
          </Button>
        ) : null}
      </View>
    </GroupCard>
  );
}

const styles = StyleSheet.create({ room: { gap: space.lg, padding: space.lg } });
