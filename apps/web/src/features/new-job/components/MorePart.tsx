// The part under "Add email, source or tax": what most calls don't need. Hide keeps what is typed.
import { type LeadSource, leadSources } from "@jovi/shared";
import { Checkbox, ChoiceChips, DrawerMore, DrawerPair, Input } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { draftLength } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { LengthField } from "./LengthField";

function Tax({ form }: { form: NewJobForm }) {
  return (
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
        error={form.errors.taxBasisPoints}
        errorPath="taxBasisPoints"
      />
    </div>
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

/** `beside`: the new look's other small buttons, in one row with its own (B1000). */
export function MorePart({ form, beside }: { form: NewJobForm; beside?: ReactNode }) {
  const { draft, errors, more, clears: isButton } = form;
  const words = more.hasValue ? "newJob.more.show" : "newJob.more.add";
  return (
    <DrawerMore
      open={more.open}
      onOpenChange={more.setOpen}
      label={t(isButton ? "newJob.add.more" : words)}
      {...{ beside, isButton }}
      title={t("newJob.more.title")}
      hideLabel={t("newJob.more.hide")}
    >
      <DrawerPair>
        <Tax form={form} />
        <Length form={form} />
      </DrawerPair>
      <AptAndEmail form={form} />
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
