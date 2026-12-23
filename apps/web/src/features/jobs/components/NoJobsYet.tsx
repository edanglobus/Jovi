import { Button, Card, EmptyState } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { Mascot } from "../../brand";
import { useOpenNewJob } from "../../ui";

/** The business has no job at all (B545, design/v4/bax/web-no-jobs.png): nothing to search yet. */
export function NoJobsYet({ canCreate }: { canCreate: boolean }) {
  const openNewJob = useOpenNewJob();
  return (
    <Card style={{ borderRadius: "var(--radius-sheet)" }}>
      <EmptyState
        picture={<Mascot pose="asleep" size={360} />}
        title={t("jobs.noneYet")}
        body={t("jobs.noneYetBody")}
      >
        {canCreate && openNewJob ? (
          <Button icon="plus" onClick={() => openNewJob()}>
            {t("jobs.newJob")}
          </Button>
        ) : null}
      </EmptyState>
    </Card>
  );
}
