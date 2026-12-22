// Loading, failed and offline for the customers list and card (no customer-specific design:
// the shared list states, as on My schedule).
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { CustomersState } from "../customers";

const looks = {
  loading: { fill: colors.surface, title: "customers.loading", body: null },
  failed: { fill: colors.dangerSoft, title: "customers.failed", body: "customers.failedBody" },
  offline: { fill: colors.warningSoft, title: "customers.offline", body: "customers.offlineBody" },
} as const;

export function StateView({
  state,
  onRetry,
}: {
  state: Exclude<CustomersState, "ready">;
  onRetry: () => void;
}) {
  const look = looks[state];
  return (
    <View style={styles.wrap}>
      <View style={[styles.card, { backgroundColor: look.fill }]} accessible>
        <Text style={state === "loading" ? styles.muted : styles.headline}>{t(look.title)}</Text>
        {look.body ? <Text style={styles.muted}>{t(look.body)}</Text> : null}
      </View>
      {state === "loading" ? null : (
        <Button variant="primary" label={t("customers.retry")} onPress={onRetry} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.lg },
  card: {
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
  },
  headline: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
});
