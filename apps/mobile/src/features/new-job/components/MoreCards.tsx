// What most calls don't need, in the new look (B956, design/v4/servlex-look, picture 20): Urgent first and a real
// switch, then the fields in one card. Same draft as MorePart.tsx, which decides what shows.
import { leadSources, taxRateText } from "@jovi/shared";
import { ChoiceChips, GroupCard, InputRow, ListRow, useColors } from "@jovi/ui";
import { Switch } from "react-native";
import { t } from "../../../i18n";
import { draftLength, type NewJobDraft, usualPrice } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { LengthChips } from "./LengthChips";

type Props = {
  form: Pick<NewJobForm, "errors" | "jobType" | "update">;
  draft: NewJobDraft;
  /** A tech's own: with the price, and none of what the owner sets. */
  isOwn: boolean;
  savedRate: number | null;
};

export function MoreCards({ form, draft, isOwn, savedRate }: Props) {
  const { errors, jobType } = form;
  return (
    <>
      {isOwn ? null : <Urgent form={form} draft={draft} />}
      <GroupCard>
        {isOwn ? (
          <InputRow
            key="price"
            icon="wallet"
            label={t("newJob.price")}
            placeholder={usualPrice(jobType) || undefined}
            value={draft.price}
            onChangeText={(value) => form.update("price", value)}
            error={errors.quotedPriceCents}
            keyboardType="decimal-pad"
            ltr
          />
        ) : null}
        <InputRow
          key="apt"
          icon="map"
          label={t("newJob.more.apt")}
          placeholder={t("newJob.aptNote.placeholder")}
          value={draft.aptNote}
          onChangeText={(value) => form.update("aptNote", value)}
        />
        <InputRow
          key="email"
          icon="mail"
          label={t("newJob.more.email")}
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
        {isOwn ? null : (
          <InputRow
            key="tax"
            icon="wallet"
            label={t("newJob.more.tax")}
            placeholder={t("priced.noTax")}
            value={draft.tax ?? taxRateText(savedRate)}
            onChangeText={(value) => form.update("tax", value)}
            error={errors.taxBasisPoints}
            keyboardType="decimal-pad"
            ltr
          />
        )}
      </GroupCard>
      {isOwn ? null : (
        <ChoiceChips
          label={t("newJob.source")}
          choices={leadSources.map((value) => ({ value, label: t(`newJob.source.${value}`) }))}
          picked={draft.leadSource}
          onPick={(value) => form.update("leadSource", value)}
          error={errors.leadSource}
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
    </>
  );
}

function Urgent({ form, draft }: Pick<Props, "form" | "draft">) {
  const colors = useColors();
  const title = t("newJob.urgent");
  const line = t("newJob.more.urgent");
  return (
    <GroupCard>
      <ListRow
        title={title}
        line={line}
        end={
          <Switch
            accessibilityLabel={title}
            accessibilityHint={line}
            value={draft.urgent}
            onValueChange={(value) => form.update("urgent", value)}
            trackColor={{ true: colors.status.success, false: colors.border.strong }}
          />
        }
      />
    </GroupCard>
  );
}
