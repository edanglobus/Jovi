// The tax and the note to the customer, as fields (B485).
import type { PricedForm, PricedFormField } from "@jovi/shared";
import { Input } from "@jovi/ui";
import { t } from "../../../i18n";
import { type PricedPage, problemText } from "../priced-view";

export function TaxAndNote({
  view: { form, problems },
  onType,
}: {
  view: Pick<PricedPage, "form" | "problems">;
  onType: (field: PricedFormField, typed: Partial<PricedForm>) => void;
}) {
  const errorOf = (field: "taxPercent" | "note") => {
    const error = problemText(field, problems[field]);
    return error && { error };
  };
  return (
    <>
      <Input
        label={t("priced.tax")}
        inputMode="decimal"
        placeholder={t("priced.noTax")}
        value={form.taxPercent}
        onChangeText={(taxPercent) => onType("taxPercent", { taxPercent })}
        {...errorOf("taxPercent")}
      />
      <Input
        label={t("priced.note")}
        multiline
        value={form.note}
        onChangeText={(note) => onType("note", { note })}
        {...errorOf("note")}
      />
    </>
  );
}
