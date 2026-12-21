// Money card (design 73:4165): collected, parts by payer, both shares. Words in ../past-job.ts.
import { Button, colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import type { MoneyCard as Card } from "../past-job";

export function MoneyCard({ card, onRetry }: { card: Card; onRetry: () => void }) {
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
        <Button variant="outline" size="small" label={card.retry} onPress={onRetry} />
      </View>
    );
  }
  return (
    <View style={styles.card}>
      <Text style={styles.headline}>{card.title}</Text>
      <Text style={styles.muted}>{card.subtitle}</Text>
      {card.rows.map((row) => (
        <View key={row.label} style={styles.row}>
          <Text style={styles.label}>{row.label}</Text>
          <Text style={styles.value}>{row.value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  center: { alignItems: "center" },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  headline: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  label: { ...textStyles.body, color: colors.ink },
  value: { ...textStyles.body, color: colors.ink },
});
