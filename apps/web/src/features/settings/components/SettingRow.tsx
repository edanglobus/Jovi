// The cards and rows of Settings, Business (B474, design v4/onboarding/web-settings-business): what is
// saved, and Edit that opens the row in its place.
import { Button, RowButton, TextLink } from "@jovi/ui/web";
import { type DragEventHandler, type ReactElement, type ReactNode, useEffect, useId } from "react";
import { t } from "../../../i18n";
import { focusFirstField, type OpenRow, type RowKey, type Rows } from "../hooks/use-open-row";
import type { RowForm as Form } from "../hooks/use-row-form";

export function SettingsCard({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="settings-card">
      <div className="settings-card-head">
        <h2 id={titleId}>{title}</h2>
        {note ? <p>{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** One titled line. `form` takes the place of everything after the title. */
export function SettingRow({
  title,
  titleId,
  form,
  end,
  children,
  onDrop,
}: {
  title: string;
  titleId: string;
  form?: ReactElement | undefined;
  /** The link or buttons at the end. */
  end?: ReactNode;
  children?: ReactNode;
  onDrop?: DragEventHandler;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset can't be laid out as a grid row with its legend
    <div
      role="group"
      aria-labelledby={titleId}
      className="settings-row"
      data-open={form ? "" : undefined}
      onDragOver={onDrop && ((event) => event.preventDefault())}
      onDrop={onDrop}
    >
      <span id={titleId} className="settings-row-title">
        {title}
      </span>
      {form ? (
        <div className="settings-row-form">{form}</div>
      ) : (
        <>
          <div className="settings-row-value">{children}</div>
          <div className="settings-row-end">{end}</div>
        </>
      )}
    </div>
  );
}

/** The saved value over a calmer line. */
export function RowValue({ value, note }: { value: string; note?: string | undefined }) {
  return (
    <>
      <span className="settings-value">{value}</span>
      {/* The space keeps the two apart in copied text and for screen readers. */}
      {note ? (
        <>
          {" "}
          <span className="settings-note">{note}</span>
        </>
      ) : null}
    </>
  );
}

export function RowLoading() {
  return <span className="settings-value-none">{t("settings.row.loading")}</span>;
}

/** A row whose own read failed; the other rows go on. */
export function FailedRow({ title, onRetry }: { title: string; onRetry: () => void }) {
  const titleId = useId();
  return (
    <SettingRow
      title={title}
      titleId={titleId}
      end={<TextLink onClick={onRetry}>{t("ui.error.retry")}</TextLink>}
    >
      <span role="alert" className="settings-value-none">
        {t("settings.row.loadFailed")}
      </span>
    </SettingRow>
  );
}

/** A row that opens in place. `value` null: "Not set", with Add. */
export function EditableRow({
  rows,
  rowKey,
  title,
  value,
  note,
  form,
}: {
  rows: Rows;
  rowKey: RowKey;
  title: string;
  value: string | null;
  note?: string | undefined;
  /** Drawn only while open, so each opening starts from what is saved. */
  form: () => ReactElement;
}) {
  const titleId = useId();
  const editId = rows.editButtonId(rowKey);
  return (
    <SettingRow
      title={title}
      titleId={titleId}
      form={rows.open === rowKey ? form() : undefined}
      end={
        // Read as "Edit Name": the word alone is the same on every row.
        <RowButton
          icon={value === null ? "plus" : "pencil"}
          id={editId}
          aria-labelledby={`${editId} ${titleId}`}
          onClick={() => rows.edit(rowKey)}
        >
          {t(value === null ? "settings.row.add" : "settings.row.edit")}
        </RowButton>
      }
    >
      {value === null ? (
        <span className="settings-value-none">{t("settings.row.notSet")}</span>
      ) : (
        <RowValue value={value} note={note} />
      )}
    </SettingRow>
  );
}

/** The fields of an open row, then what went wrong, Save and Cancel. Escape cancels. */
export function RowForm<T>({
  row,
  form,
  children,
}: {
  row: OpenRow;
  form: Form<T>;
  children: ReactNode;
}) {
  const { formId } = row;
  // Once it is drawn: a row opened from the address waits for its read.
  useEffect(() => focusFirstField(formId), [formId]);
  const cancel = () => {
    // A save on its way can't be taken back.
    if (!form.busy) row.close();
  };
  return (
    <form
      id={formId}
      noValidate
      className="settings-form"
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") cancel();
      }}
    >
      {children}
      {form.failure ? (
        <p role="alert" className="settings-problem">
          {t(form.failure)}
        </p>
      ) : null}
      {row.isHeld ? (
        <p role="alert" className="settings-problem">
          {t("settings.row.openFirst")}
        </p>
      ) : null}
      <div className="settings-form-buttons">
        <Button type="submit" aria-busy={form.busy}>
          {t("settings.save")}
        </Button>
        <Button
          variant="tertiary"
          className="settings-cancel"
          disabled={form.busy}
          onClick={cancel}
        >
          {t("settings.cancel")}
        </Button>
      </div>
    </form>
  );
}
