// Who gets it: a segment, the techs or a line under it, and two quiet links. Hidden without `job.assign`.
// Rules: ../who.ts
import { Button, FormNote, GroupCard, ListRow, Segmented, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";
import { techRows, type Who, type WhoView, whoLinks, whoNote, whoOf, whoOptions } from "../who";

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

/** The words under the choice. */
function Line({ form, view }: { form: NewJobForm; view: WhoView }) {
  const note = whoNote(view, form.techsLoading);
  if (note === null) return null;
  const isFailed = note.kind === "failed";
  return (
    <>
      <FormNote tone={isFailed ? "error" : "neutral"} announce={note.kind === "loading"}>
        {note.text}
      </FormNote>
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
