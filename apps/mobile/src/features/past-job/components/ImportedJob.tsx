// The cards of an imported job (B856). Words in ../imported-job.ts.
import { GroupCard, MoneyLines, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { importedJobView } from "../imported-job";
import type { MoneyRow } from "../past-job";

const linesOf = (rows: readonly MoneyRow[]) =>
  rows.map(({ label, value }) => ({
    key: label,
    label,
    amount: value,
    look: "quiet" as const,
  }));

function Card({ title, rows }: { title: string; rows: readonly MoneyRow[] }) {
  return (
    <GroupCard title={title}>
      <View style={styles.room}>
        <MoneyLines lines={linesOf(rows)} />
      </View>
    </GroupCard>
  );
}

export function ImportedJob({ view }: { view: ReturnType<typeof importedJobView> }) {
  return (
    <>
      {view.details.length > 0 ? (
        <Card title={t("pastJob.imported.details")} rows={view.details} />
      ) : null}
      <Card title={t("pastJob.money.title")} rows={view.money} />
      <GroupCard title={t("pastJob.imported.from")} note={view.cameFrom} />
    </>
  );
}

const styles = StyleSheet.create({ room: { padding: space.lg } });
