// The tech's own job the owner canceled (B244): what was canceled, by whom and why, and that no money
// moves. Words come from ../canceled.ts.
import { type CanceledJob as CanceledJobData, tokens } from "@jovi/shared";
import { Button, GroupCard, ListRow, TabPage } from "@jovi/ui";
import { router } from "expo-router";
import { ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { canceledView } from "../canceled";
import { phoneZone } from "../when";

export function CanceledJob({ job }: { job: CanceledJobData }) {
  const { top, bottom } = useSafeAreaInsets();
  const view = canceledView(job, phoneZone(), new Date());
  return (
    <TabPage title={view.title} subtitle={view.meta} topInset={top}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottom + tokens.space[4] }]}
      >
        <GroupCard title={view.header}>
          <ListRow accessible title={view.by} line={view.detail} />
          {view.rows.map(({ label, value }) => (
            <ListRow key={label} accessible title={label} value={value} />
          ))}
        </GroupCard>
        <Button variant="secondary" onPress={() => router.replace("/today")}>
          {t("techJob.backToToday")}
        </Button>
      </ScrollView>
    </TabPage>
  );
}

const styles = StyleSheet.create({ content: { gap: tokens.space[4] } });
