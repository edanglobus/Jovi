// The rows that stay out, each with its reason, and all of them as a file to fix.
import type { ImportLeftOut, ImportPicture } from "@jovi/shared";
import { Button, GroupCard, TextLink } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import type { ImportView } from "../hooks/use-import";
import { downloadLeftOut } from "../left-out-file";
import { jobsText, reasonText, rowText } from "../words";
import { StepFoot } from "./StepFrame";

const FIRST = 20;

function Rows({
  title,
  line,
  rows,
  sheets,
}: {
  title: string;
  line: string;
  rows: ImportLeftOut[];
  sheets: number;
}) {
  const [shown, setShown] = useState(FIRST);
  if (rows.length === 0) return null;
  return (
    <GroupCard title={title} line={line}>
      {[
        ...rows.slice(0, shown).map((row) => (
          <li key={`${row.sheet} ${row.row}`} className="import-line import-out">
            <span className="import-quiet">{rowText(row, sheets)}</span>
            <span>
              <b>{row.customer ?? t("imports.look.noName")}</b>
              <small>{row.about}</small>
            </span>
            <span>{reasonText(row)}</span>
          </li>
        )),
        ...(rows.length > shown
          ? [
              <li key="more" className="import-more">
                <TextLink onClick={() => setShown(shown + 100)}>
                  {t("imports.showMore", { count: Math.min(rows.length - shown, 100) })}
                </TextLink>
              </li>,
            ]
          : []),
      ]}
    </GroupCard>
  );
}

export function LeftOutRows({ view, picture }: { view: ImportView; picture: ImportPicture }) {
  const { leftOut, check } = picture;
  const toFix = leftOut.filter((row) => row.needsFix);
  const rest = leftOut.filter((row) => !row.needsFix);
  const sheets = picture.sheets.filter((sheet) => sheet.picked).length;
  return (
    <>
      <Rows
        title={t("imports.rowsToFix", { count: toFix.length })}
        line={t("imports.rowsToFixLine")}
        rows={toFix}
        sheets={sheets}
      />
      <Rows
        title={t("imports.rowsOut", { count: rest.length })}
        line={t("imports.rowsOutLine")}
        rows={rest}
        sheets={sheets}
      />
      <StepFoot
        line={
          check
            ? t("imports.othersReady", { jobs: jobsText(check.jobs) })
            : t("imports.problem.no_jobs")
        }
      >
        <Button
          variant="secondary"
          icon="download"
          onClick={() => downloadLeftOut(document, picture)}
        >
          {t("imports.downloadRows")}
        </Button>
        <Button onClick={() => view.goTo(check ? "check" : "columns")}>
          {check ? t("imports.backToCheck") : t("imports.back")}
        </Button>
      </StepFoot>
    </>
  );
}
