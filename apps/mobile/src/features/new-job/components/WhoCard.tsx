// Who gets it (design/v4/new-job-any-order/phone.png): everyone free, each tech, or nobody yet, and on the band
// what the choice does. Hidden without `job.assign`. Rules: ../who.ts
import { techsOnPage } from "@jovi/shared";
import { Button, ChoicePair, FormNote, GroupCard, ListRow, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { type TextKey, t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";
import { type TechRow, type Who, type WhoView, whoCard } from "../who";
import { TechListRow } from "./TechsSheet";

type Fields = Pick<NewJobForm, "techsLoading" | "zone" | "choose" | "tapTech">;

export function WhoCard({
  form,
  view,
  title = "newJob.whoGetsIt",
  onAllTechs,
}: {
  form: Fields;
  view: WhoView;
  title?: TextKey;
  onAllTechs: () => void;
}) {
  const card = whoCard(view, form.techsLoading);
  if (!card) return null;
  const { band, everyone, rows, isAlone, others } = card;
  const { shown, hasMore, pickedInList } = techsOnPage(
    rows,
    rows.filter(({ picked }) => picked).map(({ tech }) => tech.id),
  );
  const isFailed = view.techs === null && view.can.canList && !form.techsLoading;
  return (
    <GroupCard title={t(title)} count={band?.text} isCountWarning={band?.isWarning}>
      {everyone ? (
        <ListRow
          icon="users"
          title={everyone.title}
          line={everyone.line}
          {...(everyone.picked !== null && {
            checked: everyone.picked,
            onPress: () => form.choose("all"),
          })}
        />
      ) : null}
      {isFailed ? (
        <View style={styles.note}>
          <FormNote tone="error">{t("newJob.who.failed")}</FormNote>
          <Button variant="secondary" size="sm" style={styles.start} onPress={form.zone.readAgain}>
            {t("newJob.retry")}
          </Button>
        </View>
      ) : null}
      {isAlone ? (
        <View style={styles.note}>
          <FormNote>{t("newJob.who.alone")}</FormNote>
        </View>
      ) : null}
      {shown.map((row) => (
        <TechListRow key={row.tech.id} row={row} onTap={form.tapTech} />
      ))}
      {hasMore ? (
        <ListRow
          icon="search"
          title={t("newJob.who.allTechs", { count: rows.length })}
          line={countLine(rows, pickedInList)}
          onPress={onAllTechs}
        />
      ) : null}
      <ChoicePair
        label={t("newJob.whoGetsIt")}
        choices={others}
        onPick={(value) => form.choose(value as Who)}
      />
    </GroupCard>
  );
}

/** "9 free, 2 more picked". */
function countLine(rows: readonly TechRow[], pickedInList: number): string {
  const free = t("newJob.who.freeCount", {
    count: rows.filter(({ state }) => state === "free").length,
  });
  return pickedInList > 0 ? t("newJob.who.morePicked", { free, count: pickedInList }) : free;
}

const styles = StyleSheet.create({
  note: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.md },
  start: { alignSelf: "flex-start" },
});
