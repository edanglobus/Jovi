// The Settle-up day (B195) and Time zone rows (B474).
import { zoneOptions } from "@jovi/shared";
import { t } from "../../../i18n";
import { settleUpCloses, settleUpDays, zoneText } from "../business-details";
import { useRowForm } from "../hooks/use-row-form";
import type { DetailsRowProps } from "./ContactRows";
import { EditableRow, RowForm } from "./SettingRow";
import { SettingSelect } from "./SettingSelect";

function SettleUpForm({ rows, business, save }: DetailsRowProps) {
  const form = useRowForm({
    row: rows,
    start: business.settleUp.weekday,
    isSame: Object.is,
    send: (settleUpWeekday) => save({ settleUpWeekday }),
  });
  return (
    <RowForm row={rows} form={form}>
      <SettingSelect
        label={t("settings.settleUp.day")}
        value={String(form.value)}
        disabled={form.busy}
        onChange={(weekday) => form.change(Number(weekday))}
      >
        {settleUpDays().map(({ weekday, name, isDefault }) => (
          <option key={weekday} value={String(weekday)}>
            {isDefault ? t("settings.settleUp.defaultDay", { day: name }) : name}
          </option>
        ))}
      </SettingSelect>
      <p className="settings-note">
        {t("settings.settleUp.closesYourself", {
          day: settleUpCloses(business, form.value, new Date()),
        })}
      </p>
    </RowForm>
  );
}

export function SettleUpRow(props: DetailsRowProps) {
  const { business } = props;
  const { weekday } = business.settleUp;
  return (
    <EditableRow
      rows={props.rows}
      rowKey="settleUp"
      title={t("settings.settleUp.title")}
      value={settleUpDays().find((day) => day.weekday === weekday)?.name ?? null}
      note={t("settings.settleUp.closes", { day: settleUpCloses(business, weekday, new Date()) })}
      form={() => <SettleUpForm {...props} />}
    />
  );
}

function TimeZoneForm({ rows, business, save }: DetailsRowProps) {
  const form = useRowForm({
    row: rows,
    start: business.timeZone,
    isSame: Object.is,
    send: (timeZone) => save({ timeZone }),
  });
  return (
    <RowForm row={rows} form={form}>
      <SettingSelect
        label={t("settings.zone.title")}
        hideLabel
        value={form.value}
        disabled={form.busy}
        onChange={form.change}
      >
        {zoneOptions(business.timeZone).map((zone) => (
          <option key={zone} value={zone}>
            {zoneText(zone)}
          </option>
        ))}
      </SettingSelect>
      <p className="settings-note">{t("settings.zone.why")}</p>
    </RowForm>
  );
}

export function TimeZoneRow(props: DetailsRowProps) {
  return (
    <EditableRow
      rows={props.rows}
      rowKey="timeZone"
      title={t("settings.zone.title")}
      value={zoneText(props.business.timeZone)}
      note={t("settings.zone.why")}
      form={() => <TimeZoneForm {...props} />}
    />
  );
}
