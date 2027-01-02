// Who goes on New job's one page (B1000, design/v4/servlex-look, picture 69): everyone free, each tech with a word
// on their time, the person and nobody yet. What a press does is ../who.ts.
import { Button, FormNote, PersonTiles, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";
import { type WhoView, whoTiles, whoWarning } from "../who";

/** From here on a list with a search is quicker than the row. */
const MANY = 7;
const ALL = "all-techs";

export function WhoGoes({
  form,
  view,
  onAllTechs,
}: {
  form: Pick<NewJobForm, "techsLoading" | "zone" | "choose" | "tapTech">;
  view: WhoView;
  onAllTechs: () => void;
}) {
  const { techsLoading, zone, choose, tapTech } = form;
  const tiles = whoTiles(view, techsLoading);
  if (!tiles) return null;
  const count = view.techs?.others.length ?? 0;
  const isFailed = view.techs === null && view.can.canList && !techsLoading;
  const warning = whoWarning(view, techsLoading);
  const all = {
    id: ALL,
    title: t("newJob.goes.all"),
    line: t("newJob.goes.allLine", { count }),
    icon: "search" as const,
    isFree: false,
    picked: false,
  };
  const onPick = (id: string) => {
    const pick = tiles.find((tile) => tile.id === id)?.pick;
    if (!pick) return onAllTechs();
    if ("tech" in pick) tapTech(pick.tech);
    else choose(pick.who);
  };
  return (
    <View style={styles.part}>
      <PersonTiles
        label={t("newJob.whoGoes")}
        hint={count > 1 ? t("newJob.goes.several") : undefined}
        tiles={count >= MANY ? [...tiles, all] : tiles}
        onPick={onPick}
      />
      {warning ? <FormNote announce>{warning}</FormNote> : null}
      {isFailed ? (
        <>
          <FormNote tone="error">{t("newJob.who.failed")}</FormNote>
          <Button variant="secondary" size="sm" style={styles.start} onPress={zone.readAgain}>
            {t("newJob.retry")}
          </Button>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  part: { gap: space.sm },
  start: { alignSelf: "flex-start" },
});
