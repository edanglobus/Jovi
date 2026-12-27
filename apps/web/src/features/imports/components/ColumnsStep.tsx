// Step 2: where each column goes, with its first values and what we found in it.
import { type ImportColumn, type ImportKind, type ImportPicture, importKinds } from "@jovi/shared";
import { Button, Icon, Select } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { withColumn } from "../choices";
import type { ImportView } from "../hooks/use-import";
import { findingText, problemText } from "../words";
import { FileQuestions } from "./FileQuestions";
import { StepFoot } from "./StepFrame";

const ICON = { ok: "check", warning: "warning", error: "warning" } as const;

function Column({
  column,
  kind,
  onPick,
}: {
  column: ImportColumn;
  /** The picked one, also while the API still reads. */
  kind: ImportKind;
  onPick: (kind: ImportKind) => void;
}) {
  const { finding, header, index } = column;
  const name = header || t("imports.noHeader", { number: index + 1 });
  return (
    <li className="import-column" data-level={finding.level}>
      <b>{name}</b>
      <span className="import-samples">{column.samples.join(", ")}</span>
      <Select
        className="import-select"
        label={t("imports.goesTo", { column: name })}
        value={kind}
        onChange={(event) => onPick(event.target.value as ImportKind)}
        options={importKinds.map((one) => ({ value: one, label: t(`imports.kind.${one}`) }))}
      />
      <span className="import-finding" data-level={finding.level}>
        {finding.level === "none" ? null : (
          <>
            <Icon name={ICON[finding.level]} size={16} />
            {findingText(column)}
          </>
        )}
      </span>
    </li>
  );
}

export function ColumnsStep({ view, picture }: { view: ImportView; picture: ImportPicture }) {
  const { choices, busy } = view;
  const kindOf = (column: ImportColumn): ImportKind =>
    choices.columns
      ? (choices.columns.find((one) => one.index === column.index)?.kind ?? "skip")
      : column.kind;
  const problem = problemText(picture);
  const isEmpty = picture.problem?.code === "no_jobs";
  return (
    <>
      <FileQuestions view={view} picture={picture} />
      <section className="import-table" aria-label={t("imports.step.columns")}>
        <div className="import-column import-heads" aria-hidden="true">
          <span>{t("imports.head.column")}</span>
          <span>{t("imports.head.samples")}</span>
          <span>{t("imports.head.goesTo")}</span>
          <span>{t("imports.head.found")}</span>
        </div>
        <ul>
          {picture.columns.map((column) => (
            <Column
              key={column.index}
              column={column}
              kind={kindOf(column)}
              onPick={(kind) =>
                view.change((now, shown) => withColumn(now, shown, column.index, kind))
              }
            />
          ))}
        </ul>
      </section>
      <StepFoot line={problem ?? t("imports.pickedForYou")} onBack={view.restart}>
        {isEmpty && picture.leftOut.length > 0 ? (
          <Button onClick={() => view.goTo("rows")}>{t("imports.seeRows")}</Button>
        ) : (
          <Button
            loading={busy}
            disabled={problem !== null && !busy}
            onClick={() => view.goTo(view.afterColumns())}
          >
            {t("imports.next")}
          </Button>
        )}
      </StepFoot>
    </>
  );
}
