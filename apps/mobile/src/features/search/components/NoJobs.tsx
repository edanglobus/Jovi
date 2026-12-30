// The Jobs tab of a business, or a tech, with no job at all (design/v4/empty-states/phone-jobs.png,
// B561): the card to come, with the way to the first job in its first row.
import { Button, EmptyRow, GroupCard, ListRow, OutlineRows, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { Mascot, ThingCard } from "../../brand";
import { useNewJobAction } from "../../new-job";

export function NoJobs({ words }: { words: string }) {
  const newJob = useNewJobAction();
  const isNewLook = useIsNewLook();
  const button = newJob ? (
    <Button icon="plus" {...(!isNewLook && { size: "md" })} onPress={newJob.onPress}>
      {t(newJob.creates ? "newJob.title" : "addJob.title")}
    </Button>
  ) : null;
  if (isNewLook) {
    return (
      <View style={styles.page}>
        <ThingCard
          thing="jobs"
          title={t(newJob?.creates ? "search.firstCall" : "search.firstTech")}
          body={t(newJob?.creates ? "search.firstCallBody" : "search.noneBodyTech")}
        >
          {button}
        </ThingCard>
        {/* No page here: it is done on the computer. */}
        {newJob?.creates ? (
          <GroupCard>
            <ListRow icon="list" title={t("search.oldJobs")} line={t("search.oldJobsLine")} />
          </GroupCard>
        ) : null}
      </View>
    );
  }
  return (
    <GroupCard title={t("search.group.today")}>
      <EmptyRow
        icon={newJob ? "plus" : "briefcase"}
        title={t(newJob?.creates ? "search.first" : "search.firstTech")}
        body={t(newJob?.creates ? "search.noneBody" : "search.noneBodyTech")}
      >
        {button}
      </EmptyRow>
      <OutlineRows picture={<Mascot pose="asleep" size={210} />} words={words} />
    </GroupCard>
  );
}

const styles = StyleSheet.create({ page: { gap: space.md } });
