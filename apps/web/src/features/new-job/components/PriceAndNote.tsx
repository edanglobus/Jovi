// Price and the note for the tech (B859): said on most calls, so they show without opening the last part.
import { DrawerNote, Input, Textarea } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { usualPrice } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";

export function PriceAndNote({ form }: { form: NewJobForm }) {
  const { draft, errors, jobType, shareLine } = form;
  const range = usualPrice(jobType);
  return (
    <>
      <div data-field="quotedPriceCents">
        <Input
          name="price"
          inputMode="decimal"
          autoComplete="off"
          label={t("newJob.price")}
          placeholder={t("newJob.price.placeholder")}
          value={draft.price}
          onChange={(event) => form.setField("price", event.target.value)}
          {...(range && { hint: t("newJob.price.usual", { range }) })}
          error={errors.quotedPriceCents}
          errorPath="quotedPriceCents"
        />
        {shareLine === null ? null : <DrawerNote>{shareLine}</DrawerNote>}
      </div>
      <div data-field="notes">
        <Textarea
          name="notes"
          label={t("newJob.note")}
          placeholder={t("newJob.note.placeholder")}
          value={draft.notes}
          onChange={(event) => form.setField("notes", event.target.value)}
          error={errors.notes}
          errorPath="notes"
        />
      </div>
    </>
  );
}
