// What most calls don't need, of a tech's own Add a job in the new look (B956, design/v4/servlex-look, picture 20):
// the fields in one card. Same draft as MorePart.tsx, which decides what shows. New job has them in RestPart.tsx.
import { GroupCard, InputRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { type NewJobDraft, usualPrice } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";

type Props = {
  form: Pick<NewJobForm, "errors" | "jobType" | "update">;
  draft: NewJobDraft;
};

export function MoreCards({ form, draft }: Props) {
  const { errors, jobType } = form;
  return (
    <GroupCard>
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
    </GroupCard>
  );
}
