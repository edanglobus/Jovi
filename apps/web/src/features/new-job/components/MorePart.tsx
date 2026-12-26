// The part under "Add price, notes or source": what most calls don't need. Hide keeps what is typed.
import { type LeadSource, leadSources } from "@jovi/shared";
import {
  Checkbox,
  ChoiceChips,
  DrawerMore,
  DrawerNote,
  DrawerPair,
  Input,
  Textarea,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import { draftLength, usualPrice } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { CustomFields } from "./CustomFields";
import { LengthField } from "./LengthField";

function PriceAndTax({ form }: { form: NewJobForm }) {
  const { draft, errors, jobType } = form;
  const range = usualPrice(jobType);
  return (
    <DrawerPair>
      <div data-field="quotedPriceCents">
        <Input
          name="price"
          inputMode="decimal"
          autoComplete="off"
          label={t("newJob.price")}
          value={draft.price}
          onChange={(event) => form.setField("price", event.target.value)}
          {...(range && { hint: t("newJob.price.usual", { range }) })}
          error={errors.quotedPriceCents}
          errorPath="quotedPriceCents"
        />
      </div>
      <div data-field="taxBasisPoints">
        <Input
          name="tax"
          inputMode="decimal"
          autoComplete="off"
          label={t("priced.tax")}
          placeholder={t("priced.noTax")}
          hint={t("newJob.tax.hint")}
          value={form.tax}
          onChange={(event) => form.setField("tax", event.target.value)}
          error={errors.taxBasisPoints}
          errorPath="taxBasisPoints"
        />
      </div>
    </DrawerPair>
  );
}

function Length({ form }: { form: NewJobForm }) {
  const { draft, errors, jobType } = form;
  if (!jobType) return null;
  return (
    // A new job type starts again, so a box left open for the old one closes.
    <LengthField
      key={jobType.id}
      minutes={draftLength(draft, jobType)}
      error={errors.durationMinutes}
      onChange={(minutes) => form.setField("durationMinutes", minutes)}
    />
  );
}

function AptAndEmail({ form }: { form: NewJobForm }) {
  const { draft, errors } = form;
  return (
    <DrawerPair>
      <div data-field="aptNote">
        <Input
          name="aptNote"
          autoComplete="off"
          label={t("newJob.aptNote")}
          placeholder={t("newJob.aptNote.placeholder")}
          value={draft.aptNote}
          onChange={(event) => form.setField("aptNote", event.target.value)}
        />
      </div>
      <div data-field="customerEmail">
        <Input
          name="customerEmail"
          type="email"
          inputMode="email"
          autoComplete="off"
          label={t("newJob.email")}
          placeholder={t("newJob.email.placeholder")}
          value={draft.email}
          onChange={(event) => form.setField("email", event.target.value)}
          error={errors.customerEmail}
          errorPath="customerEmail"
        />
      </div>
    </DrawerPair>
  );
}

export function MorePart({ form }: { form: NewJobForm }) {
  const { draft, errors, more, techPercent } = form;
  return (
    <DrawerMore
      open={more.open}
      onOpenChange={more.setOpen}
      label={t(more.hasValue ? "newJob.more.show" : "newJob.more.add")}
      title={t("newJob.more.title")}
      hideLabel={t("newJob.more.hide")}
    >
      <CustomFields form={form} required={false} />
      <PriceAndTax form={form} />
      {techPercent === null ? null : (
        <DrawerNote>{t("newJob.techShare", { percent: techPercent })}</DrawerNote>
      )}
      <Length form={form} />
      <AptAndEmail form={form} />
      <div data-field="notes">
        <Textarea
          name="notes"
          label={t("newJob.notes")}
          placeholder={t("newJob.notes.placeholder")}
          value={draft.notes}
          onChange={(event) => form.setField("notes", event.target.value)}
          error={errors.notes}
          errorPath="notes"
        />
      </div>
      <div data-field="leadSource">
        <ChoiceChips<LeadSource>
          label={t("newJob.leadSource")}
          choices={leadSources.map((value) => ({
            value,
            label: t(`jobs.detail.source.${value}`),
          }))}
          picked={draft.leadSource}
          onPick={(source) => form.setField("leadSource", source)}
          error={errors.leadSource}
          errorPath="leadSource"
        />
      </div>
      <div data-field="urgent">
        <Checkbox
          name="urgent"
          label={t("newJob.urgent")}
          hint={t("newJob.urgent.hint")}
          checked={draft.urgent}
          onCheckedChange={(urgent) => form.setField("urgent", urgent)}
        />
      </div>
    </DrawerMore>
  );
}
