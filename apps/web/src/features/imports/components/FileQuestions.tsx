// What only the person knows about their file: which sheets, how its dates are written, and if a date
// stands for the rows under it. Each shows only when the file asks it.
import type { ImportDateOrder, ImportPicture } from "@jovi/shared";
import { Card, Checkbox, ChoiceTiles } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { withSheet } from "../choices";
import type { ImportView } from "../hooks/use-import";
import { longDay, many } from "../words";

type Change = ImportView["change"];

function sheetHint(sheet: ImportPicture["sheets"][number]): string {
  return [
    t("imports.rows", many(sheet.rows)),
    sheet.hidden ? t("imports.sheets.hidden") : null,
    sheet.sameColumns ? null : t("imports.sheets.other"),
  ]
    .filter((part) => part !== null)
    .join(", ");
}

function Sheets({ picture, change }: { picture: ImportPicture; change: Change }) {
  return (
    <Card className="import-card">
      <h2>{t("imports.sheets.title", { count: picture.sheets.length })}</h2>
      <p>{t("imports.sheets.line")}</p>
      <div className="import-sheets">
        {picture.sheets.map((sheet) => (
          <Checkbox
            key={sheet.name}
            label={sheet.name}
            hint={sheetHint(sheet)}
            checked={sheet.picked}
            disabled={sheet.rows === 0}
            onCheckedChange={() => change((choices, now) => withSheet(choices, now, sheet.name))}
          />
        ))}
      </div>
    </Card>
  );
}

function DateOrder({ view, picture }: { view: ImportView; picture: ImportPicture }) {
  const question = picture.dateQuestion;
  if (!question) return null;
  const title = t("imports.dates.title", { date: question.text });
  return (
    <Card className="import-card">
      <h2>{title}</h2>
      <p>{t("imports.dates.line")}</p>
      <ChoiceTiles<ImportDateOrder>
        label={title}
        picked={view.choices.dateOrder ?? null}
        onPick={(dateOrder) => view.change((choices) => ({ ...choices, dateOrder }))}
        choices={[
          {
            value: "month_first",
            label: longDay(question.monthFirst),
            line: t("imports.dates.monthFirst"),
          },
          {
            value: "day_first",
            label: longDay(question.dayFirst),
            line: t("imports.dates.dayFirst"),
          },
        ]}
      />
    </Card>
  );
}

function DateAbove({ view, picture }: { view: ImportView; picture: ImportPicture }) {
  if (picture.rowsWithDateAbove === 0) return null;
  const title = t("imports.above.title", { count: picture.rowsWithDateAbove });
  return (
    <Card className="import-card">
      <h2>{title}</h2>
      <p>{t("imports.above.line")}</p>
      <ChoiceTiles<"above" | "out">
        label={title}
        picked={view.choices.dateFromAbove ? "above" : "out"}
        onPick={(value) =>
          view.change((choices) => ({ ...choices, dateFromAbove: value === "above" }))
        }
        choices={[
          { value: "out", label: t("imports.above.out"), line: t("imports.above.outLine") },
          { value: "above", label: t("imports.above.use"), line: t("imports.above.useLine") },
        ]}
      />
    </Card>
  );
}

export function FileQuestions({ view, picture }: { view: ImportView; picture: ImportPicture }) {
  return (
    <>
      {picture.sheets.length > 1 ? <Sheets picture={picture} change={view.change} /> : null}
      <DateOrder view={view} picture={picture} />
      <DateAbove view={view} picture={picture} />
    </>
  );
}
