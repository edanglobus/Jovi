import { Button, DataTable, EmptyRow } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { Mascot } from "../../brand";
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
}: {
  canCreate: boolean;
  importHref: string | null;
}) {
  const openNewJob = useOpenNewJob();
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
          {canCreate && openNewJob ? (
            <Button variant="secondary" size="sm" icon="plus" onClick={() => openNewJob()}>
              {t("jobs.newJob")}
            </Button>
          ) : null}
          {importHref === null ? null : <ImportLink href={importHref} size="sm" />}
        </EmptyRow>
      }
      emptyPicture={{ picture: <Mascot pose="asleep" size={300} />, words: t("jobs.quiet") }}
    />
  );
}
