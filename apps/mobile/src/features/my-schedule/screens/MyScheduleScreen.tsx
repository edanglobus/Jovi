// My schedule (design Today / My schedule / Agenda and states-today): the tech's own taken jobs
// for the week across their businesses, by day, with business chips when there are two or more.
// Still-open jobs from before today show above today (B88); a row opens the job.
import { type Choice, ChoiceChips, colors, radius, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { AgendaRow } from "../components/AgendaRow";
import { OfflineNote, ScheduleStateCard } from "../components/ScheduleStateCard";
import { useMySchedule, useReminderSettings } from "../hooks/use-my-schedule";
import {
  agendaGroups,
  businessChips,
  rowBusiness,
  rowOpen,
  scheduleView,
  subtitle,
} from "../schedule";

// ChoiceChips takes strings; this stands for "All businesses".
const ALL = "all";

export function MyScheduleScreen({
  onOpenJob,
}: {
  onOpenJob: (businessId: string, jobId: string) => void;
}) {
  const { schedule, earlier, state } = useMySchedule();
  const [businessId, setBusinessId] = useState<string | null>(null);
  const data = schedule.data;
  const settings = useReminderSettings(data?.businesses.map((business) => business.id) ?? []);
  const groups = data ? agendaGroups(data, businessId, earlier) : [];
  const chips: Choice<string>[] = data
    ? businessChips(data).map((chip) => ({ value: chip.id ?? ALL, label: chip.label }))
    : [];
  const view = scheduleView({
    state,
    hasData: data !== undefined,
    groups: groups.length,
    chips: chips.length,
  });
  const retry = () => void schedule.refetch();

  if (view.card && !view.chips && !view.offlineNote) {
    return (
      <SafeAreaView style={styles.screen}>
        <Header subtitle={data ? subtitle(data.businesses.length) : null} />
        <ScheduleStateCard state={view.card} onRetry={retry} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <Header subtitle={data ? subtitle(data.businesses.length) : null} />
      <ScrollView contentContainerStyle={styles.content}>
        {view.offlineNote ? <OfflineNote onRetry={retry} /> : null}
        {view.chips ? (
          <ChoiceChips
            label={t("mySchedule.pickBusiness")}
            choices={chips}
            picked={businessId ?? ALL}
            onPick={(value) => setBusinessId(value === ALL ? null : value)}
          />
        ) : null}
        {view.card ? <ScheduleStateCard inline state={view.card} onRetry={retry} /> : null}
        {groups.map((group) => (
          <View key={group.title} style={styles.group}>
            <Text accessibilityRole="header" style={styles.day}>
              {group.title}
            </Text>
            <View style={styles.card}>
              {group.jobs.map((job) => (
                <AgendaRow
                  key={job.id}
                  job={job}
                  business={data ? rowBusiness(data, job) : { name: "", timeZone: "UTC" }}
                  settings={settings}
                  onOpen={() => {
                    const target = rowOpen(job);
                    onOpenJob(target.businessId, target.jobId);
                  }}
                />
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function Header({ subtitle: line }: { subtitle: string | null }) {
  const router = useRouter();
  return (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={space.md}>
        <Text style={styles.muted}>{`‹ ${t("mySchedule.back")}`}</Text>
      </Pressable>
      <Text accessibilityRole="header" style={styles.title}>
        {t("mySchedule.title")}
      </Text>
      {line ? <Text style={styles.muted}>{line}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.md },
  title: { ...textStyles.largeTitle, color: colors.ink },
  content: { gap: space.xl, padding: space.lg },
  group: { gap: space.md },
  day: { ...textStyles.headline, color: colors.ink },
  card: {
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  muted: { ...textStyles.callout, color: colors.inkMuted },
});
