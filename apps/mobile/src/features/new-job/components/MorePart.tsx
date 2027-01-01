// The part under one link: what most calls don't need. Hide keeps what is typed.
import { leadSources, taxRateText } from "@jovi/shared";
import { Checkbox, ChoiceChips, FormNote, Input, MoreRow } from "@jovi/ui";
import { View } from "react-native";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { draftLength, moreLabel, type NewJobDraft, usualPrice } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { LengthChips } from "./LengthChips";
import { MoreCards } from "./MoreCards";

type Fields = Pick<NewJobForm, "errors" | "jobType" | "more" | "update">;

/**
 * `isOwn`: a tech's Add a job (B436), with Price, and no tax, length, source or urgent: those are the owner's to
 * set. A tech sets the tax when they close it.
 */
export function MorePart({
  form,
  draft,
  isOwn = false,
  savedRate = null,
}: {
  form: Fields;
  draft: NewJobDraft;
  isOwn?: boolean;
  /** The business's tax rate: Tax shows it until another is typed. */
  savedRate?: number | null;
}) {
  const { errors, jobType, more } = form;
  if (useIsNewLook()) {
    return (
      <MoreRow
        open={more.isOpen}
        onOpenChange={more.setOpen}
        label={moreLabel(draft, isOwn)}
        title={t("newJob.more.about")}
        hideLabel={t("newJob.more.hide")}
      >
        <MoreCards form={form} draft={draft} isOwn={isOwn} savedRate={savedRate} />
      </MoreRow>
    );
  }
  return (
    <MoreRow
      open={more.isOpen}
      onOpenChange={more.setOpen}
      label={moreLabel(draft, isOwn)}
      title={t(isOwn ? "addJob.more.title" : "newJob.more.title")}
      hideLabel={t("newJob.more.hide")}
    >
      {isOwn ? (
        <Input
          isCard
          label={t("newJob.price")}
          value={draft.price}
          onChangeText={(value) => form.update("price", value)}
          hint={usualPrice(jobType)}
          error={errors.quotedPriceCents}
          keyboardType="decimal-pad"
          ltr
        />
      ) : (
        <Input
          isCard
          label={t("priced.tax")}
          placeholder={t("priced.noTax")}
          value={draft.tax ?? taxRateText(savedRate)}
          onChangeText={(value) => form.update("tax", value)}
          hint={t("newJob.tax.hint")}
          error={errors.taxBasisPoints}
          keyboardType="decimal-pad"
          ltr
        />
      )}
      {jobType && !isOwn ? (
        // A new job type starts again, so a box left open for the old one closes.
        <LengthChips
          key={jobType.id}
          minutes={draftLength(draft, jobType)}
          error={errors.durationMinutes}
          onChange={(minutes) => form.update("durationMinutes", minutes)}
        />
      ) : null}
      <Input
        isCard
        label={t("newJob.aptNote")}
        placeholder={t("newJob.aptNote.placeholder")}
        value={draft.aptNote}
        onChangeText={(value) => form.update("aptNote", value)}
      />
      <Input
        isCard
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
      {isOwn ? null : <OwnerRows form={form} draft={draft} />}
    </MoreRow>
  );
}

function OwnerRows({ form, draft }: { form: Fields; draft: NewJobDraft }) {
  return (
    <>
      <ChoiceChips
        label={t("newJob.source")}
        choices={leadSources.map((value) => ({ value, label: t(`newJob.source.${value}`) }))}
        picked={draft.leadSource}
        onPick={(value) => form.update("leadSource", value)}
        error={form.errors.leadSource}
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
    </>
  );
}
