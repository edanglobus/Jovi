// Design: design/mobile/owner-companion-new-job (Phone first, Full form, Duplicate warning) and
// Length (B143): design/mobile/new-new-job-extras-sign-out-and-notices N.1;
// design/mobile/states-new-job; from a calendar slot: owner-companion-calendar (Overlap warning).
// Who gets it and Pick techs (B79): owner-companion-new-job (Full form, Pick technicians) and
// states-new-job (Pick technicians). Logic: ../hooks/use-new-job.ts, ../who.ts, ../dispatch-flow.ts.
// Business row and sheet (B80): new-new-job-extras-sign-out-and-notices N.1 and N.2; logic in
// ../hooks/use-business-choice.ts and ../business.ts.
import { type Cents, formatMoney, leadSources } from "@jovi/shared";
import {
  LegacyButton as Button,
  ChoiceChips,
  colors,
  Dialog,
  radius,
  space,
  TextField,
  textStyles,
} from "@jovi/ui";
import { router } from "expo-router";
import type { ReactNode } from "react";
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
import { errorMessage, t } from "../../../i18n";
import { isOffline, useSignedIn } from "../../auth";
import {
  assignFailedNote,
  type CustomerParams,
  customerFromParams,
  overlapDialog,
  type SlotParams,
} from "../assign";
import { AddressSuggestions } from "../components/AddressSuggestions";
import { BusinessPickerSheet } from "../components/BusinessPickerSheet";
import { BusinessRow } from "../components/BusinessRow";
import { CustomerCard } from "../components/CustomerCard";
import { CustomFieldInput } from "../components/CustomFieldInput";
import { JobTypeTiles } from "../components/JobTypeTiles";
import { LengthChips } from "../components/LengthChips";
import { OpenJobWarning } from "../components/OpenJobWarning";
import { PickTechs } from "../components/PickTechs";
import { WhenField } from "../components/WhenField";
import { WhoGetsIt } from "../components/WhoGetsIt";
import { draftLength } from "../form";
import { useAddressSuggestions } from "../hooks/use-address-suggestions";
import { useBusinessChoice } from "../hooks/use-business-choice";
import { type NewJobForm, type OffersState, useNewJob } from "../hooks/use-new-job";
import type { LastBusinessStore } from "../last-business-store";
import { pickStepView } from "../pick-techs";
import { sendButtonLabel, whoOf, whoOptions } from "../who";

const close = () => (router.canGoBack() ? router.back() : router.replace("/today"));

/** Route params from a calendar slot; all empty from the tab bar's "+". */
type SlotRoute = Partial<Record<keyof SlotParams, string>>;
/** Route params from a customer card (B84). */
type CustomerRoute = Partial<Record<keyof CustomerParams, string>>;

/** A slot or customer card names its business (ADR 0010), when the person may create jobs there. */
function openedFrom(
  slot: SlotRoute | undefined,
  customer: CustomerRoute | undefined,
  businesses: Record<string, readonly string[]>,
) {
  const slotBusiness =
    slot?.businessId && businesses[slot.businessId]?.includes("job.create")
      ? slot.businessId
      : null;
  return { slotBusiness, fromCustomer: customer && customerFromParams(customer, businesses) };
}

/** The slot's time and, with job.assign, its tech. */
function slotParams(
  slot: SlotRoute | undefined,
  slotBusiness: string | null,
  canAssign: boolean,
): SlotParams | undefined {
  if (!slotBusiness || !slot?.scheduledAt) return undefined;
  return {
    businessId: slotBusiness,
    scheduledAt: slot.scheduledAt,
    techId: canAssign ? slot.techId : undefined,
    techName: canAssign ? slot.techName : undefined,
  };
}

export function NewJobScreen({ slot, customer }: { slot?: SlotRoute; customer?: CustomerRoute }) {
  const signedIn = useSignedIn();
  const businesses = signedIn?.businesses ?? {};
  const { slotBusiness, fromCustomer } = openedFrom(slot, customer, businesses);
  const choice = useBusinessChoice({
    userId: signedIn?.userId ?? "",
    businesses,
    fixed: slotBusiness ?? fromCustomer?.businessId ?? null,
  });
  const businessId = choice.businessId;
  // No business that allows it: nothing to show (the "+" is hidden too).
  if (!signedIn || !businessId) return <View style={styles.screen} />;
  const actions = businesses[businessId] ?? [];
  const canSeeCustomers = actions.includes("customer.view");
  const canAssign = actions.includes("job.assign");
  const canAccept = actions.includes("job.accept");
  const fromSlot = slotParams(slot, slotBusiness, canAssign);
  return (
    <>
      {/* Keyed by person and business: a switch starts a fresh form with that pair's own draft. */}
      <NewJobSheet
        key={`${signedIn.userId}.${businessId}`}
        businessId={businessId}
        userId={signedIn.userId}
        canSeeCustomers={canSeeCustomers}
        canAssign={canAssign}
        canAccept={canAccept}
        slot={fromSlot}
        fromCustomer={fromCustomer?.businessId === businessId ? fromCustomer : undefined}
        lastBusiness={choice.store}
        businessRow={choice.row ? <BusinessRow row={choice.row} onPress={choice.tap} /> : null}
      />
      <BusinessPickerSheet
        open={choice.sheetOpen}
        sheet={choice.sheet}
        onPick={choice.pick}
        onClose={choice.closeSheet}
      />
    </>
  );
}

function NewJobSheet(props: {
  businessId: string;
  userId: string;
  canSeeCustomers: boolean;
  canAssign: boolean;
  canAccept: boolean;
  slot: SlotParams | undefined;
  fromCustomer: CustomerParams | undefined;
  lastBusiness: LastBusinessStore;
  /** The Business row (B80), at the top of the details; null for one business. */
  businessRow: ReactNode;
}) {
  const { businessRow, ...options } = props;
  const form = useNewJob({ ...options, onCreated: close });
  const { draft, errors } = form;
  const addresses = useAddressSuggestions({
    businessId: props.businessId,
    lastAddress: form.customer?.lastAddress ?? null,
    onPick: form.pickAddress,
  });
  if (form.pick) {
    return (
      <SafeAreaView edges={["top", "bottom"]} style={styles.screen}>
        <PickTechs
          view={pickStepView(form.pickLoad, props.userId, draft?.when === "scheduled")}
          ticked={form.pick.ticked}
          message={form.pick.message}
          sending={form.sending}
          onTick={form.tick}
          onSend={form.sendPicked}
          onReload={form.reloadTechs}
          onClose={form.closePick}
        />
      </SafeAreaView>
    );
  }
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
          // Nested: Android's sheet would take the drag instead of the form.
          <ScrollView
            nestedScrollEnabled
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            {businessRow}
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
            <TextField
              label={t("newJob.email.label")}
              helper={t("newJob.email.hint")}
              placeholder={t("newJob.email.placeholder")}
              value={draft.customerEmail}
              onChangeText={(value) => form.update("customerEmail", value)}
              error={errors.customerEmail ?? null}
              keyboardType="email-address"
              textContentType="emailAddress"
              autoComplete="email"
              autoCorrect={false}
              maxLength={254}
              ltr
            />
            <Section title={t("newJob.address")} tag={t("newJob.requiredTag")} />
            <TextField
              label={t("newJob.street")}
              value={draft.street}
              onChangeText={(value) => {
                form.update("street", value);
                addresses.type(value);
              }}
              error={errors.address ?? null}
              helper={t("newJob.address.hint")}
              textContentType="fullStreetAddress"
            />
            <AddressSuggestions rows={addresses.rows} onPick={(row) => void addresses.pick(row)} />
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
            <Who form={form} canAssign={props.canAssign} canAccept={props.canAccept} />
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
      <Overlap form={form} />
    </SafeAreaView>
  );
}

/** Who gets it: only with job.assign here. */
function Who(props: { form: NewJobForm; canAssign: boolean; canAccept: boolean }) {
  const { form } = props;
  if (!form.draft) return null;
  const options = whoOptions({ draft: form.draft, ...props });
  if (options.length === 0) return null;
  return (
    <>
      <Section title={t("newJob.whoGetsIt")} />
      <WhoGetsIt options={options} onChoose={form.choose} onClear={form.removeTech} />
    </>
  );
}

/** Who the assign named, for its messages: "you" for I'll take it. */
const assigneeName = (draft: NewJobForm["draft"]) =>
  draft?.who === "self" ? t("newJob.self.name") : draft?.assignTo?.name;

/** The overlap dialog after assign answered tech_busy. */
function Overlap({ form }: { form: NewJobForm }) {
  const { draft, assign } = form;
  const name = assigneeName(draft);
  // No time picked: no calendar was read, so the dialog takes its short form.
  const words =
    assign?.kind === "tech_busy" && draft && name
      ? overlapDialog({
          techName: name,
          self: draft.who === "self",
          busyJobIds: assign.busyJobIds,
          calendar: assign.calendar,
          scheduledAt: draft.scheduledAt ?? "",
          durationMinutes: form.jobType ? draftLength(draft, form.jobType) : 0,
        })
      : null;
  return (
    <Dialog
      visible={words !== null}
      title={words?.title ?? ""}
      body={words?.body ?? ""}
      main={{ label: words?.pickAnother ?? "", onPress: form.pickAnotherTech }}
      second={{ label: words?.anyway ?? "", loading: form.sending, onPress: form.assignAnyway }}
      onClose={form.pickAnotherTech}
    />
  );
}

/** The job exists; only the offers did not go out. Offline: Try again sends only them. */
function OffersFooter({ form, offers }: { form: NewJobForm; offers: OffersState }) {
  const note =
    offers.kind === "no_techs"
      ? t("newJob.offers.noTechs")
      : offers.kind === "offline"
        ? t("newJob.offers.offline")
        : t("newJob.offers.failed", { message: errorMessage(offers.error) });
  return (
    <View style={styles.footer}>
      <Text accessibilityLiveRegion="polite" style={styles.banner}>
        {note}
      </Text>
      {offers.kind === "offline" ? (
        <Button
          variant="accent"
          label={t("newJob.assign.retry")}
          loading={form.sending}
          onPress={form.retryAssign}
        />
      ) : null}
      <Button variant="tinted" label={t("newJob.assign.done")} onPress={close} />
    </View>
  );
}

/** Messages, Create job (or Create anyway after the open job warning) and the draft note. */
function Footer({ form }: { form: NewJobForm }) {
  const { assign, offers } = form;
  if (offers) return <OffersFooter form={form} offers={offers} />;
  const techName = assigneeName(form.draft);
  if (techName && assign && assign.kind !== "tech_busy") {
    // The job exists; only the assign failed. Offline: Try again sends the assign only.
    const offline = assign.kind === "offline";
    return (
      <View style={styles.footer}>
        <Text accessibilityLiveRegion="polite" style={styles.banner}>
          {offline
            ? t("newJob.assign.offline", { name: techName })
            : assignFailedNote(techName, assign.error)}
        </Text>
        {offline ? (
          <Button
            variant="accent"
            label={t("newJob.assign.retry")}
            loading={form.sending}
            onPress={form.retryAssign}
          />
        ) : null}
        <Button variant="tinted" label={t("newJob.assign.done")} onPress={close} />
      </View>
    );
  }
  return (
    <View style={styles.footer}>
      {form.banner ? (
        <Text accessibilityLiveRegion="polite" style={styles.banner}>
          {form.banner}
        </Text>
      ) : null}
      <Button
        variant="accent"
        label={
          form.openJob
            ? t("newJob.createAnyway")
            : sendButtonLabel({
                canAssign: form.canAssign,
                who: form.draft ? whoOf(form.draft) : "all",
              })
        }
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
        onPick={form.pickJobType}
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
      {jobType ? (
        <LengthChips
          key={jobType.id}
          minutes={draftLength(draft, jobType)}
          error={errors.durationMinutes}
          onChange={(minutes) => form.update("durationMinutes", minutes)}
        />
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
