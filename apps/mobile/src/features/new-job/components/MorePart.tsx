// The part under "Add price, notes or source": what most calls don't need. Hide keeps what is typed.
import { leadSources, optionalFields } from "@jovi/shared";
import { Checkbox, ChoiceChips, FormNote, Input, MoreRow } from "@jovi/ui";
import { View } from "react-native";
import { t } from "../../../i18n";
import { draftLength, moreLabel, type NewJobDraft, usualPrice } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { CustomFields } from "./CustomFields";
import { LengthChips } from "./LengthChips";

export function MorePart({ form, draft }: { form: NewJobForm; draft: NewJobDraft }) {
  const { errors, jobType, more } = form;
  return (
    <MoreRow
      open={more.isOpen}
      onOpenChange={more.setOpen}
      label={moreLabel(draft, jobType)}
      title={t("newJob.more.title")}
      hideLabel={t("newJob.more.hide")}
    >
      <CustomFields form={form} draft={draft} fields={optionalFields(jobType)} />
      <Input
        label={t("newJob.price")}
        value={draft.price}
        onChangeText={(value) => form.update("price", value)}
        hint={usualPrice(jobType)}
        error={errors.quotedPriceCents}
        keyboardType="decimal-pad"
        ltr
      />
      {jobType ? (
        // A new job type starts again, so a box left open for the old one closes.
        <LengthChips
          key={jobType.id}
          minutes={draftLength(draft, jobType)}
          error={errors.durationMinutes}
          onChange={(minutes) => form.update("durationMinutes", minutes)}
        />
      ) : null}
      <Input
        label={t("newJob.aptNote")}
        placeholder={t("newJob.aptNote.placeholder")}
        value={draft.aptNote}
        onChangeText={(value) => form.update("aptNote", value)}
      />
      <Input
        label={t("newJob.email.label")}
        hint={t("newJob.email.hint")}
        placeholder={t("newJob.email.placeholder")}
        value={draft.customerEmail}
        onChangeText={(value) => form.update("customerEmail", value)}
        error={errors.customerEmail}
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={254}
        ltr
      />
      <Input
        label={t("newJob.notes")}
        placeholder={t("newJob.notes.placeholder")}
        value={draft.notes}
        onChangeText={(value) => form.update("notes", value)}
        error={errors.notes}
        multiline
      />
      <ChoiceChips
        label={t("newJob.source")}
        choices={leadSources.map((value) => ({ value, label: t(`newJob.source.${value}`) }))}
        picked={draft.leadSource}
        onPick={(value) => form.update("leadSource", value)}
        error={errors.leadSource}
      />
      <View>
        <Checkbox
          label={t("newJob.urgent")}
          checked={draft.urgent}
          onCheckedChange={(value) => form.update("urgent", value)}
          accessibilityHint={t("newJob.urgent.hint")}
        />
        <FormNote>{t("newJob.urgent.hint")}</FormNote>
      </View>
    </MoreRow>
  );
}
