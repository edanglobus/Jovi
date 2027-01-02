// The files that came in before, and taking one back.
import { DEFAULT_LOCALE, formatDate, type JobImport } from "@jovi/shared";
import { Button, Dialog, FormNote, GroupCard } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { Banner, browserTimeZone } from "../../ui";
import type { PastImports } from "../hooks/use-past-imports";
import { jobsText, many, money } from "../words";

/** "Dec 27, 2026, 9:40 AM", by the browser's clock: the person did it here. */
const whenText = (at: string) =>
  formatDate(at, { locale: DEFAULT_LOCALE, timeZone: browserTimeZone() });

const aboutText = (one: JobImport) =>
  [
    `${jobsText(one.jobs)}, ${money(one.chargedCents)}`,
    one.createdByName
      ? t("imports.past.by", { when: whenText(one.createdAt), name: one.createdByName })
      : whenText(one.createdAt),
  ].join(". ");

function UndoCheck({ past }: { past: PastImports }) {
  const { asking } = past;
  return (
    <Dialog
      role="alertdialog"
      open={asking !== null}
      onOpenChange={(open) => {
        if (!open) past.keep();
      }}
      title={t("imports.undo.title")}
      description={
        asking
          ? t("imports.undo.line", {
              jobs: jobsText(asking.jobs),
              customers: t("imports.customers", many(asking.newCustomers)),
            })
          : ""
      }
      footer={
        <>
          <Button variant="secondary" onClick={past.keep}>
            {t("imports.undo.keep")}
          </Button>
          <Button variant="destructive" loading={past.undoing} onClick={past.confirm}>
            {t("imports.undo.yes")}
          </Button>
        </>
      }
    >
      {past.hasFailed ? <FormNote tone="error">{t("imports.undo.failed")}</FormNote> : null}
    </Dialog>
  );
}

export function YourImports({ past }: { past: PastImports }) {
  const { undone } = past;
  return (
    <>
      {undone ? (
        <Banner
          type="success"
          title={t("imports.undone")}
          body={t("imports.undoneLine", {
            jobs: jobsText(undone.jobs),
            customers: t("imports.customers", many(undone.customers)),
          })}
        />
      ) : null}
      {past.imports.length > 0 ? (
        <GroupCard title={t("imports.past.title")}>
          {past.imports.map((one) => (
            <li key={one.id} className="import-line">
              <span>
                <b>{one.fileName}</b>
                <small>{aboutText(one)}</small>
              </span>
              <Button
                variant="secondary"
                size="sm"
                aria-label={t("imports.undo.of", { file: one.fileName })}
                onClick={() => past.ask(one)}
              >
                {t("imports.undo.yes")}
              </Button>
            </li>
          ))}
        </GroupCard>
      ) : null}
      <UndoCheck past={past} />
    </>
  );
}
