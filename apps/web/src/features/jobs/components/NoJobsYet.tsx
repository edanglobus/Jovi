import { Button, DataTable, EmptyRow } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { Mascot } from "../../brand";
import { useOpenNewJob } from "../../ui";
import { jobColumns } from "./JobsTable";

const NO_ROWS: never[] = [];

/** The business has no job at all (B545, B559, design/v4/empty-states/web-jobs.png): the table to
 * come, with the way to the first job in its first row. Nothing to search or filter yet. */
export function NoJobsYet({ canCreate, timeZone }: { canCreate: boolean; timeZone: string }) {
  const openNewJob = useOpenNewJob();
  return (
    <DataTable
      label={t("jobs.title")}
      columns={jobColumns(timeZone, new Date())}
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
        </EmptyRow>
      }
      emptyPicture={{ picture: <Mascot pose="asleep" size={300} />, words: t("jobs.quiet") }}
    />
  );
}
