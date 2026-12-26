// The Tax rate row (B487): what the Tax field of a new job or estimate starts with, and who keeps
// the tax (B719).
import { taxPercentText, taxRateOfText } from "@jovi/shared";
import { Input } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { checkTaxRate } from "../business-details";
import { useRowForm } from "../hooks/use-row-form";
import type { DetailsRowProps } from "./ContactRows";
import { EditableRow, RowForm } from "./SettingRow";
import { SettingSelect } from "./SettingSelect";

const rateText = (taxBasisPoints: number | undefined): string | null =>
  taxBasisPoints === undefined ? null : taxPercentText(taxBasisPoints);

function TaxRateForm({ rows, business, save }: DetailsRowProps) {
  const form = useRowForm({
    row: rows,
    start: rateText(business.taxBasisPoints) ?? "",
    isSame: (a, b) => taxRateOfText(a) === taxRateOfText(b),
    check: checkTaxRate,
    send: (typed) => save({ taxBasisPoints: taxRateOfText(typed) }),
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

const keeperNote = (techSharesTax: boolean) =>
  t(techSharesTax ? "settings.taxShare.splitNote" : "settings.taxShare.businessNote");

function TaxShareForm({ rows, business, save }: DetailsRowProps) {
  const form = useRowForm({
    row: rows,
    start: business.techSharesTax ?? false,
    isSame: Object.is,
    send: (techSharesTax) => save({ techSharesTax }),
  });
  return (
    <RowForm row={rows} form={form}>
      <SettingSelect
        label={t("settings.taxShare.title")}
        hideLabel
        value={String(form.value)}
        disabled={form.busy}
        onChange={(value) => form.change(value === "true")}
      >
        <option value="false">{t("settings.taxShare.business")}</option>
        <option value="true">{t("settings.taxShare.split")}</option>
      </SettingSelect>
      <p className="settings-note">{keeperNote(form.value)}</p>
      <p className="settings-note">{t("settings.taxShare.fromNow")}</p>
    </RowForm>
  );
}

export function TaxShareRow(props: DetailsRowProps) {
  const { techSharesTax = false } = props.business;
  return (
    <EditableRow
      rows={props.rows}
      rowKey="taxShare"
      title={t("settings.taxShare.title")}
      value={t(techSharesTax ? "settings.taxShare.split" : "settings.taxShare.business")}
      note={keeperNote(techSharesTax)}
      form={() => <TaxShareForm {...props} />}
    />
  );
}
