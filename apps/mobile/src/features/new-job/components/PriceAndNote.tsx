// Price and the note for the tech (B858): typed on many calls, so they stand on the page.
import { GroupCard, InputRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { type NewJobDraft, usualPrice } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";

type Fields = Pick<NewJobForm, "errors" | "jobType" | "update">;

export function PriceAndNote({ form, draft }: { form: Fields; draft: NewJobDraft }) {
  const { errors, jobType, update } = form;
  return (
    <GroupCard>
      <InputRow
        icon="wallet"
        label={t("newJob.price")}
        placeholder={usualPrice(jobType) || t("newJob.price.placeholder")}
        value={draft.price}
        onChangeText={(value) => update("price", value)}
        error={errors.quotedPriceCents}
        keyboardType="decimal-pad"
        ltr
      />
      <InputRow
        icon="message"
        label={t("newJob.note")}
        placeholder={t("newJob.note.placeholder")}
        value={draft.notes}
        onChangeText={(value) => update("notes", value)}
        error={errors.notes}
        multiline
      />
    </GroupCard>
  );
}
