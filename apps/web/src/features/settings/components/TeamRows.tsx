// The Tech share and Team rows (B474).
import type { TeamMember } from "@jovi/shared";
import { Icon, type IconName } from "@jovi/ui/web";
import { useId } from "react";
import { t } from "../../../i18n";
import { AppLink, stepPercent } from "../../ui";
import type { FieldErrors } from "../business-details";
import type { OpenRow, Rows } from "../hooks/use-open-row";
import { type SaveAnswer, useRowForm } from "../hooks/use-row-form";
import type { TeamRows } from "../hooks/use-team-rows";
import {
  exampleText,
  exampleTitle,
  SHARE_STEP,
  setSharesText,
  shareCountsText,
  shareOf,
  teamText,
} from "../tech-share";
import { EditableRow, FailedRow, RowForm, RowLoading, RowValue, SettingRow } from "./SettingRow";

const checkShare = (text: string): FieldErrors =>
  shareOf(text) === null ? { share: "settings.share.wrong" } : {};

function Step({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: IconName;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className="settings-step"
      disabled={disabled}
      onClick={onPress}
    >
      <Icon name={icon} size={18} />
    </button>
  );
}

/** Typed text with a % after it, one number to the eye. */
function PercentField({
  label,
  value,
  readOnly,
  onChange,
  errorId,
}: {
  label: string;
  value: string;
  readOnly: boolean;
  onChange: (value: string) => void;
  /** The line that says what is wrong; none when it is right. */
  errorId: string | undefined;
}) {
  return (
    <label className="settings-percent" data-wrong={errorId ? "" : undefined}>
      <span className="settings-hidden">{label}</span>
      <input
        inputMode="numeric"
        autoComplete="off"
        maxLength={5}
        value={value}
        readOnly={readOnly}
        // As wide as its digits, so the % stays by them.
        size={1}
        style={{ inlineSize: `${Math.max(1, value.length)}ch` }}
        onChange={({ target }) => onChange(target.value.replace("%", ""))}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
      />
      <span aria-hidden="true">%</span>
    </label>
  );
}

function ShareForm({
  row,
  saved,
  members,
  save,
}: {
  row: OpenRow;
  saved: number;
  members: TeamMember[] | undefined;
  save: (percent: number) => Promise<SaveAnswer>;
}) {
  const form = useRowForm({
    row,
    start: String(saved),
    isSame: (a, b) => a.trim() === b.trim(),
    check: checkShare,
    send: (text) => save(shareOf(text) ?? saved),
  });
  const percent = shareOf(form.value);
  const error = form.errorOf("share");
  const errorId = useId();
  const step = (by: number) => form.change(String(stepPercent(percent ?? saved, by)));
  return (
    <RowForm row={row} form={form}>
      <div className="settings-share">
        <Step
          icon="minus"
          label={t("ui.percent.lower")}
          disabled={form.busy}
          onPress={() => step(-SHARE_STEP)}
        />
        <PercentField
          label={t("settings.share.title")}
          value={form.value}
          readOnly={form.busy}
          onChange={form.change}
          errorId={error && errorId}
        />
        <Step
          icon="plus"
          label={t("ui.percent.raise")}
          disabled={form.busy}
          onPress={() => step(SHARE_STEP)}
        />
        <span className="settings-value-none">{t("settings.share.ofEachJob")}</span>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="settings-problem">
          {error}
        </p>
      ) : null}
      {percent === null ? null : (
        <div className="settings-example">
          <strong>{exampleTitle()}</strong>
          <span data-money="">{exampleText(percent, saved)}</span>
        </div>
      )}
      <p className="settings-note">{shareCountsText(members)}</p>
    </RowForm>
  );
}

export function ShareRow({ rows, reads }: { rows: Rows; reads: TeamRows }) {
  const title = t("settings.share.title");
  const titleId = useId();
  const { share, team, saveShare } = reads;
  const { percent } = share;
  if (percent === undefined) {
    return share.failed ? (
      <FailedRow title={title} onRetry={share.retry} />
    ) : (
      <SettingRow title={title} titleId={titleId}>
        <RowLoading />
      </SettingRow>
    );
  }
  return (
    <EditableRow
      rows={rows}
      rowKey="share"
      title={title}
      value={t("settings.share.value", { percent })}
      note={setSharesText(team.members)}
      form={() => <ShareForm row={rows} saved={percent} members={team.members} save={saveShare} />}
    />
  );
}

export function TeamRow({ team }: { team: TeamRows["team"] }) {
  const title = t("settings.team.title");
  const titleId = useId();
  if (team.failed) return <FailedRow title={title} onRetry={team.retry} />;
  const { members, invites } = team;
  return (
    <SettingRow
      title={title}
      titleId={titleId}
      end={
        <AppLink href="/team" className="settings-link">
          {t("settings.team.open")}
        </AppLink>
      }
    >
      {members && invites ? <RowValue value={teamText(members, invites)} /> : <RowLoading />}
    </SettingRow>
  );
}
