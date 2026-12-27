// Money card (design 73:4165): collected, parts by payer, both shares. Words in ../past-job.ts.
import { Button, LegacyButton, radius, space, textStyles, themed } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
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
  const styles = useStyles();
  if (card.kind === "loading") {
    return (
      <View style={[styles.card, styles.center]}>
        <Text style={styles.muted}>{card.message}</Text>
      </View>
    );
  }
  if (card.kind === "failed") {
    return (
      <View style={[styles.card, styles.center]}>
        <Text style={styles.muted}>{card.message}</Text>
        <LegacyButton variant="outline" size="small" label={card.retry} onPress={onRetry} />
      </View>
    );
  }
  return (
    <View style={styles.card}>
      <Text style={styles.headline}>{card.title}</Text>
      <Text style={styles.muted}>{card.subtitle}</Text>
      {card.told ? <Text style={styles.label}>{card.told}</Text> : null}
      {card.rows.map((row, index) => (
        // Two parts rows read the same when the tech and the business share a name.
        // biome-ignore lint/suspicious/noArrayIndexKey: the rows never reorder
        <View key={index} style={styles.row}>
          <Text style={styles.label}>{row.label}</Text>
          <Text style={styles.value}>{row.value}</Text>
        </View>
      ))}
      {onFix ? (
        <Button variant="secondary" onPress={onFix}>
          {t("pastJob.fix")}
        </Button>
      ) : null}
    </View>
  );
}

const useStyles = themed((colors) => ({
  card: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.legacy.surface,
  },
  center: { alignItems: "center" },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.legacy.separator,
  },
  headline: { ...textStyles.headline, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
  label: { ...textStyles.body, color: colors.legacy.ink },
  value: { ...textStyles.body, color: colors.legacy.ink },
}));
