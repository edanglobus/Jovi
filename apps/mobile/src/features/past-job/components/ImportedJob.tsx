// The cards of an imported job (B856). Words in ../imported-job.ts.
import { radius, space, textStyles, themed } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { importedJobView } from "../imported-job";
import type { MoneyRow } from "../past-job";

function Card({ title, rows }: { title: string; rows: readonly MoneyRow[] }) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Text style={styles.headline}>{title}</Text>
      {rows.map(({ label, value }) => (
        <View key={label} style={styles.row}>
          <Text style={styles.muted}>{label}</Text>
          <Text style={styles.value}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

export function ImportedJob({ view }: { view: ReturnType<typeof importedJobView> }) {
  const styles = useStyles();
  return (
    <>
      {view.details.length > 0 ? (
        <Card title={t("pastJob.imported.details")} rows={view.details} />
      ) : null}
      <Card title={t("pastJob.money.title")} rows={view.money} />
      <View style={styles.card}>
        <Text style={styles.headline}>{t("pastJob.imported.from")}</Text>
        <Text style={styles.muted}>{view.cameFrom}</Text>
      </View>
    </>
  );
}

const useStyles = themed((colors) => ({
  card: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.legacy.surface,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: space.lg,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.legacy.separator,
  },
  headline: { ...textStyles.headline, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
  // A long note takes more lines and pushes nothing off the card.
  value: { ...textStyles.body, color: colors.legacy.ink, flexShrink: 1 },
}));
