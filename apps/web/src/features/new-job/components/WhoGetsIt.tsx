// Who gets it: all free techs, one tech, the caller or nobody yet. Hidden without `job.assign`.

import type { TodayTech } from "@jovi/shared";
import { Button, DrawerField, DrawerNote, DrawerPicks, Segmented } from "@jovi/ui/web";
import { personName, t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";
import { techLine } from "../who";

/** What is under the choice: the techs, or the line in their place. */
function Techs({ form }: { form: NewJobForm }) {
  const { who } = form;
  const itemOf = (tech: TodayTech) => ({
    id: tech.id,
    name: personName(tech.name),
    // The board knows this moment only, so a later job shows no word on who is free.
    line: who.isNow ? techLine(tech, who.timeZone) : undefined,
  });
  if (who.who === "me" || who.who === "none") return null;
  if (who.isLoading && (who.isNow || who.who === "one")) {
    return <DrawerNote role="status">{t("newJob.who.loading")}</DrawerNote>;
  }
  if (who.who === "free") {
    // No board: the offer goes out without a check on who is free.
    if (!who.others) return <DrawerNote>{t("newJob.who.everyone")}</DrawerNote>;
    if (!who.freeNow) return <DrawerNote>{t("newJob.who.checkLater")}</DrawerNote>;
    if (who.freeNow.length === 0) return <DrawerNote>{t("newJob.who.noneFree")}</DrawerNote>;
    return <DrawerPicks label={t("newJob.who.free")} items={who.freeNow.map(itemOf)} />;
  }
  if (!who.others) {
    return (
      <DrawerNote
        role="alert"
        action={
          <Button size="sm" variant="secondary" onClick={who.retry}>
            {t("newJob.retry")}
          </Button>
        }
      >
        {t("newJob.who.failed")}
      </DrawerNote>
    );
  }
  if (who.others.length === 0) return <DrawerNote>{t("newJob.who.empty")}</DrawerNote>;
  return (
    <DrawerPicks
      label={t("newJob.pickTech")}
      items={who.others.map(itemOf)}
      picked={who.tech?.id ?? null}
      onPick={(id) => form.setField("techId", id)}
    />
  );
}

export function WhoGetsIt({ form }: { form: NewJobForm }) {
  const { options, who } = form.who;
  if (options.length === 0) return null;
  return (
    <div data-field="who">
      <DrawerField label={t("newJob.whoGetsIt")}>
        <Segmented
          fill
          label={t("newJob.whoGetsIt")}
          options={options.map(({ id }) => ({ value: id, label: t(`newJob.who.${id}`) }))}
          value={who}
          onValueChange={(id) => form.setField("who", id)}
        />
        <Techs form={form} />
      </DrawerField>
    </div>
  );
}
