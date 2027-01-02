// The team's day beside the form (B1036): a name says who is asked, an empty hour who and when, and "I'll take it" in
// the caller's own column makes the job theirs.
import { businessClock, GRID_HOURS, nowLine } from "@jovi/shared";
import { DrawerNote, FormSideTitle, TeamHours } from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import { t } from "../../../i18n";
import { dayHourLabels, dayName, useNow, useVisible } from "../../ui";
import { teamDayQuery } from "../api";
import { draftLength } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { dayBeside, teamColumns, teamOpensAt, USUAL_MINUTES } from "../team-day";
import { withTechs, withWho } from "../who";
import { WhoGetsIt } from "./WhoGetsIt";

export function TeamToday({ form }: { form: NewJobForm }) {
  const { businessId, draft, jobType, who, zone } = form;
  const now = useNow();
  const part = { when: draft.when, scheduledAt: draft.scheduledAt };
  const visible = useVisible();
  const shown = zone.timeZone && who.others ? dayBeside(part, now, zone.timeZone) : null;
  const query = teamDayQuery(businessId, shown);
  const day = useQuery({ ...query, refetchInterval: visible ? query.refetchInterval : false });
  // No board or no day: the list of today's form says who can go.
  if (!who.others || zone.zone === "failed" || day.isError) return <WhoGetsIt form={form} />;
  if (!day.data) return <DrawerNote role="status">{t("newJob.day.loading")}</DrawerNote>;

  const { me } = who;
  const name = draft.customerName.trim();
  const rows = who.card?.rows ?? [];
  const view = {
    calendar: day.data,
    now,
    others: who.others,
    rows,
    busyNow: who.busyNow,
    me: me && { ...me, isPicked: who.who === "me" },
    part,
    minutes: jobType ? draftLength(draft, jobType) : USUAL_MINUTES,
    customer: name === "" ? null : name,
    isDraft: form.missing !== null,
  };
  const picked = rows.filter((row) => row.picked).map((row) => row.tech.id);
  // A made job has only its next step left, for the ones it was made for.
  const columns = teamColumns(
    view,
    !form.jobExists && {
      onName: (id) => form.setWho(who.tapped(id)),
      onTake: form.takeIt,
      onTime: (id, next) =>
        form.update({
          ...draft,
          ...next,
          // Several who are picked stay, wherever the press is: only the time moves.
          ...(picked.length < 2 &&
            !picked.includes(id) &&
            (id === me?.id ? withWho("me") : withTechs([id]))),
        }),
    },
  );
  const { from, timeZone } = day.data;
  const isToday = businessClock(now, timeZone).day === from;
  const band = who.card?.band;
  return (
    <div
      data-field="who"
      style={{ display: "flex", flexDirection: "column", flex: 1, minBlockSize: 0 }}
    >
      <FormSideTitle
        title={t("newJob.day.title")}
        {...(!isToday && { aside: dayName(from, now, timeZone) })}
        warning={band?.isWarning ? band.text : undefined}
      />
      <TeamHours
        label={t("newJob.day.title")}
        opensAt={teamOpensAt(view)}
        place={`${from} ${part.when} ${part.scheduledAt}`}
        fromHour={GRID_HOURS.from}
        hours={dayHourLabels()}
        nowMinute={nowLine(now, from, timeZone)}
        columns={columns}
      />
    </div>
  );
}
