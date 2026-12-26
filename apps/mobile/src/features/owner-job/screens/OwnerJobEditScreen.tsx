// Edit job (B273, design E.1 owner-job-edit-job-default, Figma 223:21800): the job's time and
// length, and its address, price, notes and Urgent (B628). The job type card opens the Job type sheet (B311, design 252:9008). What shows and what
// is sent is decided in ../edit-job.ts; the save in ../hooks/use-edit-job.ts.
import { businessClock } from "@jovi/shared";
import {
  LegacyButton as Button,
  Dialog,
  Icon,
  radius,
  StateCard,
  space,
  textStyles,
  themed,
  useColors,
} from "@jovi/ui";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { pickerDate } from "../../job-time";
import { CustomFieldInput, LengthChips } from "../../new-job";
import { PickerField } from "../../picker-field";
import { JobExtras } from "../components/JobExtras";
import { JobTypeSheet } from "../components/JobTypeSheet";
import { editOverlapDialog } from "../edit-job";
import { type EditJobForm, useEditJob } from "../hooks/use-edit-job";
import { ownerJobStateCard } from "../owner-job";

export function OwnerJobEditScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const form = useEditJob(businessId, jobId, () => router.back());

  const cancel = (
    <View style={styles.cancelRow}>
      <Button
        variant="ghost"
        size="small"
        label={t("ownerJob.edit.cancel")}
        onPress={form.cancel}
      />
    </View>
  );

  const { flow, job, timeZone } = form;
  if (!flow || !job || !timeZone) {
    const card = ownerJobStateCard(form.state === "ready" ? "loading" : form.state);
    return (
      <SafeAreaView style={styles.screen}>
        {cancel}
        <StateCard
          tone={card.tone}
          title={card.title}
          body={card.body}
          action={card.action ? { label: card.action.label, onPress: form.refetch } : null}
        />
      </SafeAreaView>
    );
  }

  const view = flow.view(new Date());
  const shownAt = pickerDate(businessClock(new Date(view.at), timeZone));
  return (
    <SafeAreaView style={styles.screen}>
      {cancel}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.head}>
          <Text style={styles.muted}>{view.header}</Text>
          <Text accessibilityRole="header" style={styles.title}>
            {view.title}
          </Text>
        </View>
        <View style={styles.field}>
          <Pressable accessibilityRole="button" onPress={form.openJobTypes} style={styles.card}>
            <View style={styles.grow}>
              <Text style={styles.headline}>{view.jobType.name}</Text>
              <Text style={styles.muted}>{view.jobType.line}</Text>
            </View>
            <Icon name="chevron-forward" color={colors.legacy.inkMuted} />
          </Pressable>
          {view.jobTypeProblem ? <Text style={styles.error}>{view.jobTypeProblem}</Text> : null}
        </View>
        {form.fields.map((field) => (
          <CustomFieldInput
            key={field.key}
            field={field}
            value={view.customFields[field.key]}
            error={view.fieldErrors[`customFields.${field.key}`]}
            onChange={(value) => form.typeField(field.key, value)}
          />
        ))}
        <PickerField
          label={t("ownerJob.edit.date")}
          text={view.date}
          mode="date"
          value={shownAt}
          error={null}
          onPick={form.pickTime}
        />
        <PickerField
          label={t("ownerJob.edit.startTime")}
          text={view.startTime}
          mode="time"
          value={shownAt}
          error={view.startTimeProblem}
          onPick={form.pickTime}
        />
        <LengthChips
          minutes={view.length.minutes}
          error={view.length.problem ?? undefined}
          onChange={form.pickLength}
        />
        <JobExtras businessId={businessId} view={view} onEdit={form.editExtras} />
        {form.message ? <Text style={styles.error}>{form.message}</Text> : null}
        <Button
          variant="accent"
          size="large"
          label={t("ownerJob.edit.save")}
          loading={form.saving}
          onPress={() => void form.save()}
        />
      </ScrollView>
      <Overlap form={form} />
      {view.jobTypeSheetOpen ? (
        <JobTypeSheet
          job={job}
          pickedId={view.jobTypeId}
          onPick={form.pickJobType}
          onClose={form.closeJobTypes}
        />
      ) : null}
    </SafeAreaView>
  );
}

/** New job's overlap words after the save answered tech_busy. */
function Overlap({ form }: { form: EditJobForm }) {
  const { busy, flow, job } = form;
  const view = flow?.view(new Date());
  const words =
    busy && job && view
      ? editOverlapDialog({
          techName: job.techName ?? "",
          busyJobIds: busy.busyJobIds,
          calendar: busy.calendar,
          scheduledAt: view.at,
          durationMinutes: view.length.minutes,
        })
      : null;
  return (
    <Dialog
      visible={words !== null}
      title={words?.title ?? ""}
      body={words?.body ?? ""}
      main={{ label: words?.changeTime ?? "", onPress: form.changeTime }}
      second={{
        label: words?.anyway ?? "",
        loading: form.saving,
        onPress: () => void form.saveAnyway(),
      }}
      onClose={form.changeTime}
    />
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.legacy.background },
  cancelRow: { flexDirection: "row", paddingHorizontal: space.lg, paddingTop: space.lg },
  content: { gap: space.lg, padding: space.lg },
  head: { gap: space.xs },
  title: { ...textStyles.largeTitle, color: colors.legacy.ink },
  headline: { ...textStyles.headline, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.legacy.surface,
  },
  field: { gap: space.xs },
  grow: { flex: 1, gap: space.xs },
  error: { ...textStyles.callout, color: colors.legacy.danger },
}));
