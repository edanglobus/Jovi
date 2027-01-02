// The team's day beside the form (B908): a press on a name, on the time under it or on an empty hour says who goes and when.
import { businessClock, firstNameOf, GRID_HOURS, nowLine } from "@jovi/shared";
import { DrawerNote, FormSideTitle, TeamHours } from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import { personName, t } from "../../../i18n";
import { dayHourLabels, dayName, timeText, useVisible } from "../../ui";
import { teamDayQuery } from "../api";
import { draftLength } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import type { WhenAsked } from "../hooks/use-when-asked";
import { dayBeside, teamColumns, teamOpensAt, USUAL_MINUTES } from "../team-day";
import { withTechs, withWho } from "../who";
import { WhoGetsIt } from "./WhoGetsIt";

type Props = { form: NewJobForm; when: WhenAsked };

/** What the choice does, else what to press. */
function sayOf({ who }: NewJobForm, { part }: WhenAsked, timeZone: string) {
  const { card } = who;
  const band = who.who === "free" ? null : card?.band;
  if (band?.isWarning) return { line: band.text, tone: "warning" as const };
  const picked = card?.rows.filter((row) => row.picked) ?? [];
  const isOne = who.who === "one" && picked.length === 1 && picked[0]?.state === "free";
  if (isOne && picked[0] && (part.when === "now" || part.scheduledAt)) {
    const name = firstNameOf(personName(picked[0].tech.name));
    const line =
      part.when === "now" || !part.scheduledAt
        ? t("newJob.band.freeNow", { name })
        : t("newJob.band.freeFrom", { name, time: timeText(new Date(part.scheduledAt), timeZone) });
    return { line, tone: "free" as const };
  }
  if (band) return { line: band.text, tone: "plain" as const };
  const hasSeveral = (who.others?.length ?? 0) > 1;
  return {
    line: t(hasSeveral ? "newJob.day.several" : "newJob.day.press"),
    tone: "plain" as const,
  };
}

export function TeamToday({ form, when }: Props) {
  const { businessId, draft, jobType, who, zone } = form;
  const { now, asked, part } = when;
  const visible = useVisible();
  const shown =
    zone.timeZone && who.others ? (when.openDay ?? dayBeside(part, now, zone.timeZone)) : null;
  const query = teamDayQuery(businessId, shown);
  const day = useQuery({ ...query, refetchInterval: visible ? query.refetchInterval : false });
  // No board or no day: the list of today's form says who can go.
  if (!who.others || zone.zone === "failed" || day.isError) return <WhoGetsIt form={form} />;
  if (!day.data) return <DrawerNote role="status">{t("newJob.day.loading")}</DrawerNote>;

  const { me } = who;
  const name = draft.customerName.trim();
  const view = {
    calendar: day.data,
    now,
    others: who.others,
    rows: who.card?.rows ?? [],
    busyNow: who.busyNow,
    me: me && { ...me, isPicked: who.who === "me" },
    asked,
    part,
    minutes: jobType ? draftLength(draft, jobType) : USUAL_MINUTES,
    customer: name === "" ? null : name,
    jobType: jobType?.name ?? null,
    isDraft: form.missing !== null,
  };
  const columns = teamColumns(view, {
    onName: (id) =>
      form.setWho(id === me?.id ? withWho(who.who === "me" ? "free" : "me") : who.tapped(id)),
    onSpot: (id, next) =>
      form.update({
        ...draft,
        ...when.land(next),
        ...(id === me?.id ? withWho("me") : withTechs([id])),
      }),
  });
  const { from, timeZone } = day.data;
  const isToday = businessClock(now, timeZone).day === from;
  return (
    <div
      data-field="who"
      style={{ display: "flex", flexDirection: "column", flex: 1, minBlockSize: 0 }}
    >
      <FormSideTitle
        title={t("newJob.day.title")}
        {...(!isToday && { aside: dayName(from, now, timeZone) })}
        {...sayOf(form, when, timeZone)}
      />
      <TeamHours
        label={t("newJob.day.title")}
        opensAt={teamOpensAt(view)}
        place={`${day.data.from} ${part.when} ${part.scheduledAt}`}
        fromHour={GRID_HOURS.from}
        hours={dayHourLabels()}
        nowMinute={nowLine(now, day.data.from, day.data.timeZone)}
        columns={columns}
      />
    </div>
  );
}
