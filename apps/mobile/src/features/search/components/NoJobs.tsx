// The Jobs tab of a business, or a tech, with no job at all (design/v4/empty-states/phone-jobs.png,
// B561): the card to come, with the way to the first job in its first row.
import { Button, EmptyRow, GroupCard, OutlineRows } from "@jovi/ui";
import { t } from "../../../i18n";
import { Mascot } from "../../brand";
import { useNewJobAction } from "../../new-job";

export function NoJobs({ words }: { words: string }) {
  const newJob = useNewJobAction();
  return (
    <GroupCard title={t("search.group.today")}>
      <EmptyRow
        icon={newJob ? "plus" : "briefcase"}
        title={t(newJob?.creates ? "search.first" : "search.firstTech")}
        body={t(newJob?.creates ? "search.noneBody" : "search.noneBodyTech")}
      >
        {newJob ? (
          <Button icon="plus" size="md" onPress={newJob.onPress}>
            {t(newJob.creates ? "newJob.title" : "addJob.title")}
          </Button>
        ) : null}
      </EmptyRow>
      <OutlineRows picture={<Mascot pose="asleep" size={210} />} words={words} />
    </GroupCard>
  );
}
