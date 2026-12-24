// The Tax rate row (B487): what the Tax field of a new estimate starts with.
import { taxPercentText } from "@jovi/shared";
import { Input } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { checkTaxRate, taxRateOf } from "../business-details";
import { useRowForm } from "../hooks/use-row-form";
import type { DetailsRowProps } from "./ContactRows";
import { EditableRow, RowForm } from "./SettingRow";

const rateText = (taxBasisPoints: number | undefined): string | null =>
  taxBasisPoints === undefined ? null : taxPercentText(taxBasisPoints);

function TaxRateForm({ rows, business, save }: DetailsRowProps) {
  const form = useRowForm({
    row: rows,
    start: rateText(business.taxBasisPoints) ?? "",
    isSame: (a, b) => taxRateOf(a) === taxRateOf(b),
    check: checkTaxRate,
    send: (typed) => save({ taxBasisPoints: taxRateOf(typed) }),
  });
  return (
    <RowForm row={rows} form={form}>
      <Input
        label={t("settings.taxRate.title")}
        hideLabel
        inputMode="decimal"
        autoComplete="off"
        placeholder={t("priced.noTax")}
        value={form.value}
        readOnly={form.busy}
        onChange={({ target }) => form.change(target.value)}
        error={form.errorOf("taxBasisPoints")}
      />
      <p className="settings-note">{t("settings.taxRate.savedStay")}</p>
    </RowForm>
  );
}

export function TaxRateRow(props: DetailsRowProps) {
  return (
    <EditableRow
      rows={props.rows}
      rowKey="taxRate"
      title={t("settings.taxRate.title")}
      value={rateText(props.business.taxBasisPoints)}
      note={t("settings.taxRate.filledIn")}
      form={() => <TaxRateForm {...props} />}
    />
  );
}
