import { Button, DataTable, EmptyRow, EmptyState } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { Mascot, objects } from "../../brand";
import { ImportLink } from "../../imports";
import { useOpenNewJob } from "../../ui";
import { jobColumns } from "./JobsTable";

const NO_ROWS: never[] = [];
/** Only the heads show, so the zone and the time change nothing. */
const HEADS = jobColumns("UTC", new Date(0));

/** The business has no job at all (B545, B559, design/v4/empty-states/web-jobs.png): the table to
 * come, with the way to the first job in its first row. Nothing to search or filter yet. */
export function NoJobsYet({
  canCreate,
  importHref,
  isNewLook,
}: {
  canCreate: boolean;
  importHref: string | null;
  isNewLook: boolean;
}) {
  const openNewJob = useOpenNewJob();
  const actions = (
    <>
      {canCreate && openNewJob ? (
        <Button
          variant={isNewLook ? "primary" : "secondary"}
          size={isNewLook ? "md" : "sm"}
          icon="plus"
          onClick={() => openNewJob()}
        >
          {t("jobs.newJob")}
        </Button>
      ) : null}
      {importHref === null ? null : (
        <ImportLink href={importHref} {...(!isNewLook && { size: "sm" })} />
      )}
    </>
  );
  if (isNewLook) {
    return (
      <EmptyState title={t("jobs.firstCall")} body={t("jobs.firstCallBody")} object={objects.jobs}>
        {actions}
      </EmptyState>
    );
  }
  return (
    <DataTable
      label={t("jobs.title")}
      columns={HEADS}
      groups={NO_ROWS}
      rowId={(job) => job.id}
      card={() => ({ start: null })}
      outline
      empty={
        <EmptyRow title={t("jobs.first")} body={t("jobs.firstBody")}>
          {actions}
        </EmptyRow>
      }
      emptyPicture={{ picture: <Mascot pose="asleep" size={300} />, words: t("jobs.quiet") }}
    />
  );
}
