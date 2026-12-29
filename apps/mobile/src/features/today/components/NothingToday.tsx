// A day with no job at all (B937, design/v4/servlex-look/11-empty-and-error.webp). A day whose jobs are all done has the
// mascot in its place: `NoJobsAhead`.
import { Button } from "@jovi/ui";
import { t } from "../../../i18n";
import { ThingCard } from "../../brand";
import { useNewJobAction } from "../../new-job";

export function NothingToday({ line }: { line: string }) {
  const newJob = useNewJobAction();
  return (
    <ThingCard thing="done" title={t("nothingToday.title")} body={line}>
      {newJob ? (
        <Button variant="secondary" icon="plus" onPress={newJob.onPress}>
          {t("nothingToday.add")}
        </Button>
      ) : null}
    </ThingCard>
  );
}
