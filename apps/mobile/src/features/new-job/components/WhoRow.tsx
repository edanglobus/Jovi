// Who gets it: a segment, the techs or a line under it, and two quiet links. Hidden without `job.assign`.
// Rules: ../who.ts
import { Button, FormNote, GroupCard, ListRow, Segmented, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";
import { techRows, type Who, type WhoView, whoLine, whoLinks, whoOf, whoOptions } from "../who";

export function WhoRow({ form, view }: { form: NewJobForm; view: WhoView }) {
  const options = whoOptions(view);
  if (options.length === 0) return null;
  return (
    <View style={styles.row}>
      <Segmented<Who>
        field
        label={t("newJob.whoGetsIt")}
        options={options.map(({ id, label }) => ({ value: id, label }))}
        value={options.find(({ selected }) => selected)?.id ?? null}
        onValueChange={form.choose}
      />
      <Techs form={form} view={view} />
      <Line form={form} view={view} />
      <View style={styles.links}>
        {whoLinks(view).map(({ id, label, selected }) => (
          <Button
            key={id}
            variant="tertiary"
            size="sm"
            aria-pressed={selected}
            {...(selected && { icon: "check" })}
            onPress={() => form.choose(id)}
          >
            {label}
          </Button>
        ))}
      </View>
    </View>
  );
}

/** One tech: a row for each, one of them picked. */
function Techs({ form, view }: { form: NewJobForm; view: WhoView }) {
  const rows =
    whoOf(view.draft, view.can) === "assign"
      ? techRows({ ...view, timeZone: form.zone.timeZone })
      : [];
  if (rows.length === 0) return null;
  return (
    <GroupCard role="radiogroup" aria-label={t("newJob.pickTech")}>
      {rows.map(({ id, name, line, picked }) => (
        <ListRow
          key={id}
          avatar={name}
          title={name}
          {...(line !== null && { line })}
          picked={picked}
          onPress={() => form.pickTech({ id, name })}
        />
      ))}
    </GroupCard>
  );
}

/** The words under the choice. While the board loads, not yet that it failed or is not there. */
function Line({ form, view }: { form: NewJobForm; view: WhoView }) {
  const who = whoOf(view.draft, view.can);
  if (form.techsLoading && (who === "all" || who === "assign")) {
    const isListMissing = who === "assign" && view.draft.assignTo === null;
    return isListMissing ? <FormNote announce>{t("newJob.who.loading")}</FormNote> : null;
  }
  const line = whoLine(view);
  if (line === null) return null;
  const isFailed = who === "assign" && view.techs === null;
  return (
    <>
      <FormNote tone={isFailed ? "error" : "neutral"}>{line}</FormNote>
      {isFailed ? (
        <Button variant="secondary" size="sm" style={styles.start} onPress={form.zone.readAgain}>
          {t("newJob.retry")}
        </Button>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.sm },
  links: { flexDirection: "row", flexWrap: "wrap", columnGap: space.sm },
  start: { alignSelf: "flex-start" },
});
