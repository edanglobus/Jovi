// The last group of New job's one page (B1034): the price, where they found the business, and one row for the note and
// what most jobs don't need. Each is kept as it is typed.
import { leadSources } from "@jovi/shared";
import {
  ChoiceChips,
  FieldGroup,
  IconField,
  Input,
  OpenRow,
  SideGroup,
  SwitchRow,
  Textarea,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import { draftLength, tidyPrice, usualPrice } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { hasMoreTrouble, moreWords, sourceLabel } from "../page";
import { LengthField } from "./LengthField";

type Props = { form: NewJobForm };

export function RestPart({ form }: Props) {
  const { draft, errors, jobType, shown } = form;
  const range = usualPrice(jobType);
  const add = t("newJob.page.add");
  return (
    <FieldGroup>
      <IconField key="price" icon="tag" add={add}>
        <div data-field="quotedPriceCents">
          <Input
            name="price"
            inputMode="decimal"
            autoComplete="off"
            label={t("newJob.price")}
            placeholder={range ? t("newJob.price.usual", { range }) : t("newJob.price")}
            value={shown.price}
            onChange={(event) =>
              form.update({ ...draft, price: event.target.value, isOwnPrice: true })
            }
            onBlur={() => {
              const price = tidyPrice(draft.price);
              if (price !== draft.price) form.setField("price", price);
            }}
            error={errors.quotedPriceCents}
            errorPath="quotedPriceCents"
          />
        </div>
      </IconField>
      <OpenRow
        key="source"
        icon="megaphone"
        label={t("newJob.page.source")}
        title={t("newJob.leadSource")}
        value={shown.leadSource ? sourceLabel(shown.leadSource) : ""}
        add={add}
        error={errors.leadSource}
        errorPath="leadSource"
      >
        {(close) => (
          <ChoiceChips
            label={t("newJob.leadSource")}
            hideLabel
            choices={leadSources.map((value) => ({ value, label: sourceLabel(value) }))}
            picked={shown.leadSource}
            onPick={(leadSource) => {
              form.update({ ...draft, leadSource, isOwnSource: true });
              close();
            }}
          />
        )}
      </OpenRow>
      <OpenRow
        key="more"
        icon="message"
        label={t("newJob.page.more")}
        value={moreWords(draft, jobType)}
        add={add}
        error={hasMoreTrouble(errors) ? t("newJob.page.moreCheck") : undefined}
        errorPath="more"
      >
        {() => <More form={form} />}
      </OpenRow>
    </FieldGroup>
  );
}

function More({ form }: Props) {
  const { draft, errors, jobType, setField } = form;
  const add = t("newJob.page.add");
  return (
    <SideGroup>
      <Textarea
        name="notes"
        rows={1}
        label={t("newJob.page.note")}
        placeholder={add}
        value={draft.notes}
        onChange={(event) => setField("notes", event.target.value)}
        error={errors.notes}
        errorPath="notes"
      />
      <SwitchRow
        name="urgent"
        label={t("newJob.urgent")}
        checked={draft.urgent}
        onCheckedChange={(urgent) => setField("urgent", urgent)}
        error={errors.urgent}
      />
      <Input
        name="aptNote"
        autoComplete="off"
        label={t("newJob.page.apt")}
        placeholder={add}
        value={draft.aptNote}
        onChange={(event) => setField("aptNote", event.target.value)}
      />
      <Input
        name="customerEmail"
        type="email"
        inputMode="email"
        autoComplete="off"
        label={t("newJob.email")}
        placeholder={add}
        value={draft.email}
        onChange={(event) => setField("email", event.target.value)}
        error={errors.customerEmail}
        errorPath="customerEmail"
      />
      <Input
        name="tax"
        inputMode="decimal"
        autoComplete="off"
        label={t("priced.tax")}
        placeholder={t("priced.noTax")}
        value={form.tax}
        onChange={(event) => setField("tax", event.target.value)}
        error={errors.taxBasisPoints}
        errorPath="taxBasisPoints"
      />
      {jobType ? (
        <LengthField
          key={jobType.id}
          label={t("newJob.page.length")}
          unset={draft.durationMinutes === null ? add : undefined}
          minutes={draftLength(draft, jobType)}
          error={errors.durationMinutes}
          onChange={(minutes) => setField("durationMinutes", minutes)}
        />
      ) : null}
    </SideGroup>
  );
}
