// Design: design/mobile/owner-companion-new-job (Phone first, Full form, Duplicate warning) and
// design/mobile/states-new-job. Logic: ../hooks/use-new-job.ts.
import { type Cents, formatMoney, leadSources } from "@jovi/shared";
import { Button, ChoiceChips, colors, radius, space, TextField, textStyles } from "@jovi/ui";
import { router } from "expo-router";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { isOffline, useSignedIn } from "../../auth";
import { jobBusinessId } from "../business";
import { CustomerCard } from "../components/CustomerCard";
import { CustomFieldInput } from "../components/CustomFieldInput";
import { JobTypeTiles } from "../components/JobTypeTiles";
import { OpenJobWarning } from "../components/OpenJobWarning";
import { WhenField } from "../components/WhenField";
import { type NewJobForm, useNewJob } from "../hooks/use-new-job";

const close = () => (router.canGoBack() ? router.back() : router.replace("/today"));

export function NewJobScreen() {
  const signedIn = useSignedIn();
  const businessId = signedIn ? jobBusinessId(signedIn.businesses) : null;
  // No business that allows it: nothing to show (the Today button is hidden too).
  if (!signedIn || !businessId) return <View style={styles.screen} />;
  const canSeeCustomers = signedIn.businesses[businessId]?.includes("customer.view") ?? false;
  return (
    // Keyed by person and business: a switch starts a fresh form with that pair's own draft.
    <NewJobSheet
      key={`${signedIn.userId}.${businessId}`}
      businessId={businessId}
      userId={signedIn.userId}
      canSeeCustomers={canSeeCustomers}
    />
  );
}

function NewJobSheet(props: { businessId: string; userId: string; canSeeCustomers: boolean }) {
  const form = useNewJob({ ...props, onCreated: close });
  const { draft, errors } = form;
  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.screen}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          {t("newJob.title")}
        </Text>
        <Button variant="tinted" size="small" label={t("newJob.close")} onPress={close} />
      </View>
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {draft ? (
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <TextField
              label={t("newJob.phone")}
              value={draft.phone}
              onChangeText={(value) => form.update("phone", value)}
              error={errors.phone ?? null}
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              ltr
            />
            {form.openJob ? <OpenJobWarning name={form.customer?.name ?? null} /> : null}
            {form.customer ? <CustomerCard customer={form.customer} /> : null}
            <TextField
              label={t("newJob.name")}
              value={draft.customerName}
              onChangeText={(value) => form.update("customerName", value)}
              error={errors.customerName ?? null}
              textContentType="name"
            />
            <Section title={t("newJob.address")} tag={t("newJob.requiredTag")} />
            <TextField
              label={t("newJob.street")}
              value={draft.street}
              onChangeText={(value) => form.update("street", value)}
              error={errors.address ?? null}
              textContentType="fullStreetAddress"
            />
            <TextField
              label={t("newJob.apt")}
              placeholder={t("newJob.aptHint")}
              value={draft.aptNote}
              onChangeText={(value) => form.update("aptNote", value)}
            />
            <Section title={t("newJob.jobType")} />
            <JobTypes form={form} />
            <Section title={t("newJob.when")} />
            <WhenField
              when={draft.when}
              scheduledAt={draft.scheduledAt}
              businessTimeZone={form.timeZone.data}
              zoneFailed={form.timeZone.isError}
              error={errors.scheduledAt}
              onNow={form.pickNow}
              onPick={form.pickTime}
              onRetry={() => void form.timeZone.refetch()}
            />
            <View style={styles.urgent}>
              <View style={styles.fill}>
                <Text style={styles.urgentTitle}>{t("newJob.urgent")}</Text>
                <Text style={styles.muted}>{t("newJob.urgentBody")}</Text>
              </View>
              <Switch
                accessibilityLabel={t("newJob.urgent")}
                value={draft.urgent}
                onValueChange={(value) => form.update("urgent", value)}
                trackColor={{ true: colors.danger, false: colors.separator }}
              />
            </View>
            <Section title={t("newJob.priceAndSource")} tag={t("newJob.optionalTag")} />
            <TextField
              label={t("newJob.price")}
              value={draft.price}
              onChangeText={(value) => form.update("price", value)}
              error={errors.quotedPriceCents ?? null}
              keyboardType="decimal-pad"
              prefix="$"
              ltr
            />
            <ChoiceChips
              label={t("newJob.source")}
              choices={leadSources.map((value) => ({ value, label: t(`newJob.source.${value}`) }))}
              picked={draft.leadSource}
              onPick={(value) => form.update("leadSource", value)}
              error={errors.leadSource}
            />
            <TextField
              label={t("newJob.notes")}
              value={draft.notes}
              onChangeText={(value) => form.update("notes", value)}
              error={errors.notes ?? null}
            />
          </ScrollView>
        ) : (
          <View style={styles.fill} />
        )}
        <Footer form={form} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Messages, Create job (or Create anyway after the open job warning) and the draft note. */
function Footer({ form }: { form: NewJobForm }) {
  return (
    <View style={styles.footer}>
      {form.banner ? (
        <Text accessibilityLiveRegion="polite" style={styles.banner}>
          {form.banner}
        </Text>
      ) : null}
      <Button
        variant="accent"
        label={form.openJob ? t("newJob.createAnyway") : t("newJob.create")}
        loading={form.sending}
        // Job types first: without them the job type can't be checked or marked.
        disabled={!form.draft || !form.jobTypes.isSuccess}
        onPress={() => void form.submit(form.openJob)}
      />
      <Text style={[styles.saved, form.saveFailed && styles.notSaved]}>
        {form.saveFailed ? t("newJob.draftNotSaved") : t("newJob.draftSaved")}
      </Text>
    </View>
  );
}

/** Job type tiles with their loading, error, offline and empty states, then its fields. */
function JobTypes({ form }: { form: NewJobForm }) {
  const { jobTypes, jobType, draft, errors } = form;
  if (!draft) return null;
  if (jobTypes.isPending) return <Text style={styles.muted}>{t("newJob.typesLoading")}</Text>;
  if (jobTypes.isError) {
    return (
      <View style={styles.state}>
        <Text style={styles.muted}>
          {isOffline(jobTypes.error) ? t("newJob.typesOffline") : t("newJob.typesFailed")}
        </Text>
        <Button
          variant="tinted"
          size="small"
          label={t("newJob.retry")}
          onPress={() => void jobTypes.refetch()}
        />
      </View>
    );
  }
  if (jobTypes.data.length === 0) return <Text style={styles.muted}>{t("newJob.typesEmpty")}</Text>;
  return (
    <View style={styles.group}>
      <JobTypeTiles
        label={t("newJob.jobType")}
        jobTypes={jobTypes.data}
        picked={draft.jobTypeId}
        onPick={(id) => form.update("jobTypeId", id)}
      />
      {errors.jobTypeId ? <Text style={styles.error}>{errors.jobTypeId}</Text> : null}
      {jobType && jobType.priceMinCents !== null && jobType.priceMaxCents !== null ? (
        <Text style={styles.hint}>
          {t("newJob.priceHint", {
            name: jobType.name,
            min: formatMoney(jobType.priceMinCents as Cents),
            max: formatMoney(jobType.priceMaxCents as Cents),
          })}
        </Text>
      ) : null}
      {jobType?.fields.map((field) => (
        <CustomFieldInput
          key={field.key}
          field={field}
          value={draft.customFields[field.key]}
          error={errors[`customFields.${field.key}`]}
          onChange={(value) => form.setCustomField(field.key, value)}
        />
      ))}
      {jobType && jobType.fields.length > 0 ? (
        <Text style={styles.muted}>{t("newJob.fieldsNote")}</Text>
      ) : null}
    </View>
  );
}

function Section({ title, tag }: { title: string; tag?: string }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {tag ? <Text style={styles.muted}>{tag}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    backgroundColor: colors.surface,
  },
  title: { ...textStyles.title1, color: colors.ink },
  body: { padding: space.xl, gap: space.lg },
  section: { flexDirection: "row", alignItems: "baseline", gap: space.sm, marginTop: space.sm },
  sectionTitle: { ...textStyles.headline, color: colors.ink },
  group: { gap: space.md },
  state: { gap: space.sm, alignItems: "flex-start" },
  muted: { ...textStyles.footnote, color: colors.inkMuted },
  hint: {
    ...textStyles.footnote,
    color: colors.inkMuted,
    alignSelf: "flex-start",
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.sm,
    backgroundColor: colors.soft,
  },
  error: { ...textStyles.footnote, color: colors.danger },
  urgent: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  urgentTitle: { ...textStyles.headline, color: colors.ink },
  footer: {
    gap: space.sm,
    padding: space.xl,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.separator,
  },
  banner: { ...textStyles.footnote, color: colors.danger, textAlign: "center" },
  saved: { ...textStyles.footnote, color: colors.inkMuted, textAlign: "center" },
  notSaved: { color: colors.danger },
});
