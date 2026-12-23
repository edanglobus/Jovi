// Who gets it: all free techs, one tech, the caller or nobody yet. Hidden without `job.assign`.

import type { TodayTech } from "@jovi/shared";
import { Button, DrawerNote, DrawerPicks, Segmented } from "@jovi/ui/web";
import { personName, t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";

type WhoView = NewJobForm["who"];

const itemOf = (tech: TodayTech, who: WhoView) => ({
  id: tech.id,
  name: personName(tech.name),
  line: who.lineOf(tech),
});

/** All free techs: who gets the offer, or why nobody is named. */
function FreeTechs({ who }: { who: WhoView }) {
  // No board: the offer goes out without a check on who is free.
  if (!who.others) return <DrawerNote>{t("newJob.who.everyone")}</DrawerNote>;
  if (who.isAsking) return <DrawerNote role="status">{t("newJob.who.loading")}</DrawerNote>;
  if (!who.free) return <DrawerNote>{t("newJob.who.checkLater")}</DrawerNote>;
  if (who.free.length === 0) {
    const none = who.isNow ? "newJob.who.noneFree" : "newJob.who.noneFreeThen";
    return <DrawerNote>{t(none)}</DrawerNote>;
  }
  return (
    <DrawerPicks label={t("newJob.who.free")} items={who.free.map((tech) => itemOf(tech, who))} />
  );
}

/** What is under the choice: the techs, or the line in their place. */
function Techs({ form }: { form: NewJobForm }) {
  const { who } = form;
  if (who.who === "me" || who.who === "none") return null;
  if (who.isLoading && (who.isNow || who.who === "one")) {
    return <DrawerNote role="status">{t("newJob.who.loading")}</DrawerNote>;
  }
  if (who.who === "free") return <FreeTechs who={who} />;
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
      items={who.others.map((tech) => itemOf(tech, who))}
      picked={who.tech?.id ?? null}
      onPick={(id) => form.setField("techId", id)}
    />
  );
}

export function WhoGetsIt({ form }: { form: NewJobForm }) {
  const { options, who } = form.who;
  if (options.length === 0) return null;
  return (
    <div data-field="who" style={{ display: "grid", gap: "var(--space-lg)" }}>
      <Segmented
        field
        label={t("newJob.whoGetsIt")}
        options={options.map(({ id }) => ({ value: id, label: t(`newJob.who.${id}`) }))}
        value={who}
        onValueChange={(id) => form.setField("who", id)}
      />
      <Techs form={form} />
    </div>
  );
}
