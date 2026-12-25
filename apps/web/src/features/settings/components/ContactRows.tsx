// The Name, Phone and Address rows (B474).
import { addressBody, BUSINESS_NAME_MAX_LENGTH, type BusinessDetails, oneLine } from "@jovi/shared";
import { Input, PhoneInput } from "@jovi/ui/web";
import { useEffect } from "react";
import { t } from "../../../i18n";
import { phoneText } from "../../ui";
import {
  ADDRESS_FIELDS,
  addressForm,
  addressLine,
  checkAddress,
  checkName,
  checkPhone,
  type FieldErrors,
  isSameAddress,
} from "../business-details";
import type { DetailsChange } from "../hooks/use-business-details";
import type { OpenRow, Rows } from "../hooks/use-open-row";
import { type SaveAnswer, useRowForm } from "../hooks/use-row-form";
import { EditableRow, RowForm } from "./SettingRow";

export type DetailsRowProps = {
  rows: Rows;
  business: BusinessDetails;
  save: (change: DetailsChange) => Promise<SaveAnswer>;
};

/** What is typed in an open name or phone, for the preview. */
export type Typed = { row: "name" | "phone"; text: string } | null;

const isSameText = (a: string, b: string) => a.trim() === b.trim();

/** One text field: the name or the phone. */
function TextForm({
  row,
  field,
  title,
  start,
  maxLength,
  check,
  send,
  onTyped,
}: {
  row: OpenRow;
  field: "name" | "phone";
  title: string;
  start: string;
  maxLength?: number;
  check: (text: string) => FieldErrors;
  send: (text: string) => Promise<SaveAnswer>;
  onTyped: (typed: Typed) => void;
}) {
  const form = useRowForm({ row, start, isSame: isSameText, check, send });
  const { value } = form;
  useEffect(() => onTyped({ row: field, text: value }), [onTyped, field, value]);
  const common = {
    label: title,
    hideLabel: true,
    autoComplete: "off",
    value,
    readOnly: form.busy,
    error: form.errorOf(field),
  };
  return (
    <RowForm row={row} form={form}>
      {field === "phone" ? (
        <PhoneInput {...common} onValueChange={form.change} />
      ) : (
        <Input
          {...common}
          maxLength={maxLength}
          onChange={({ target }) => form.change(target.value)}
        />
      )}
    </RowForm>
  );
}

type TextRowProps = DetailsRowProps & { onTyped: (typed: Typed) => void };

export function NameRow({ rows, business, save, onTyped }: TextRowProps) {
  const title = t("settings.name.title");
  return (
    <EditableRow
      rows={rows}
      rowKey="name"
      title={title}
      value={business.name}
      form={() => (
        <TextForm
          row={rows}
          field="name"
          title={title}
          start={business.name}
          maxLength={BUSINESS_NAME_MAX_LENGTH}
          check={checkName}
          send={(name) => save({ name: oneLine(name) })}
          onTyped={onTyped}
        />
      )}
    />
  );
}

export function PhoneRow({ rows, business, save, onTyped }: TextRowProps) {
  const title = t("settings.phone.title");
  const phone = phoneText(business.phone);
  return (
    <EditableRow
      rows={rows}
      rowKey="phone"
      title={title}
      value={phone || null}
      form={() => (
        <TextForm
          row={rows}
          field="phone"
          title={title}
          start={phone}
          check={checkPhone}
          send={(typed) => save({ phone: typed.trim() || null })}
          onTyped={onTyped}
        />
      )}
    />
  );
}

function AddressForm({ rows, business, save }: DetailsRowProps) {
  const form = useRowForm({
    row: rows,
    start: addressForm(business.address),
    isSame: isSameAddress,
    check: checkAddress,
    send: (typed) => save({ address: addressBody(typed, business.address) }),
  });
  return (
    <RowForm row={rows} form={form}>
      <div className="settings-address">
        {ADDRESS_FIELDS.map(({ key, labelKey, maxLength }) => (
          <div key={key} data-field={key}>
            <Input
              label={t(labelKey)}
              autoComplete="off"
              maxLength={maxLength}
              value={form.value[key]}
              readOnly={form.busy}
              onChange={({ target }) => form.change({ ...form.value, [key]: target.value })}
              error={form.errorOf(key)}
            />
          </div>
        ))}
      </div>
      <p className="settings-note">{t("settings.address.why")}</p>
    </RowForm>
  );
}

export function AddressRow(props: DetailsRowProps) {
  const { address } = props.business;
  return (
    <EditableRow
      rows={props.rows}
      rowKey="address"
      title={t("settings.address.title")}
      value={address && addressLine(address)}
      form={() => <AddressForm {...props} />}
    />
  );
}
