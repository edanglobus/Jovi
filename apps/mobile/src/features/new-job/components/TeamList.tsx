// The team to pick from on Who goes (B1035): each one's day as a line with this job on it, a word on their time,
// and a check. "I'll take it" is always last. Rules: ../who.ts and ../team-lines.ts
import { Button, FormNote, GroupCard, Input, TeamHours, TeamRow } from "@jovi/ui";
import { type ReactElement, useState } from "react";
import { View } from "react-native";
import { t } from "../../../i18n";
import { draftLength } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { useTeamDay } from "../hooks/use-team-day";
import { busyUntil, busyWords, type JobPlace, teamDay, teamHours } from "../team-lines";
import { type TechRow, techRows, type WhoView } from "../who";

/** From here on a search is quicker than the list. */
const MANY = 7;

type Fields = Pick<NewJobForm, "jobType" | "zone" | "techsLoading" | "team">;

/** Where the job is in the day; its length is the type's until another is set. */
export function useJobPlace({ jobType }: Pick<Fields, "jobType">, { draft }: WhoView): JobPlace {
  const isNow = draft.when === "now" || draft.scheduledAt === null;
  return {
    start: isNow ? new Date().toISOString() : (draft.scheduledAt ?? ""),
    minutes: jobType ? draftLength(draft, jobType) : 60,
    isNow,
  };
}

/** The word and the line of one person's day, when the day is known. */
export function useDays(form: Fields, view: WhoView) {
  const { timeZone } = form.zone;
  const job = useJobPlace(form, view);
  const calendar = useTeamDay({ ...form.team, start: job.start, timeZone });
  return {
    dayOf: (id: string) => calendar && teamDay(id, calendar, { job, now: new Date() }),
    untilOf: (id: string) => calendar && busyUntil(id, calendar, job),
    isRead: calendar !== null,
    hours: calendar && timeZone ? teamHours(job, timeZone) : [],
    busy: (until: string | null) => busyWords(until, timeZone ?? "UTC"),
  };
}

type Days = ReturnType<typeof useDays>;

function wordOf({ tech, state, line }: TechRow, days: Days) {
  if (state === "busy") {
    return { word: days.busy(days.untilOf(tech.id)), tone: "warning" as const };
  }
  if (state === "free") return { word: t("newJob.page.free"), tone: "good" as const };
  return { word: line ?? "", tone: "neutral" as const };
}

type Props = {
  form: Fields;
  view: WhoView;
  isPicked: (row: TechRow) => boolean;
  onTap: NewJobForm["tapTech"];
  /** The ones a waiting job is out to, who can't be pressed; then who takes no offers can't be asked too. */
  askedIds?: readonly string[] | undefined;
  /** "I'll take it", with the person's own day; left out: they can't. */
  take?: { isOff: boolean; onPress: () => void } | undefined;
};

export function TeamList({ form, view, isPicked, onTap, askedIds, take }: Props) {
  const [typed, setTyped] = useState("");
  const days = useDays(form, view);
  const rows = techRows(view);
  const wanted = typed.trim().toLowerCase();
  const found = rows.filter(({ tech }) => tech.name.toLowerCase().includes(wanted));
  const people = found.map((row) =>
    techRow(row, {
      days,
      isPicked,
      onTap,
      isAsked: askedIds?.includes(row.tech.id) ?? false,
      isOfferOnly: askedIds !== undefined,
    }),
  );
  if (take) people.push(ownRow(form, days, take));
  return (
    <>
      {rows.length >= MANY ? (
        <Input
          label={t("newJob.who.find")}
          hideLabel
          icon="search"
          placeholder={t("newJob.who.find")}
          value={typed}
          onChangeText={setTyped}
          autoCorrect={false}
          autoComplete="off"
        />
      ) : null}
      {wanted !== "" && found.length === 0 ? (
        <FormNote announce>{t("newJob.who.nobodyCalled", { name: typed.trim() })}</FormNote>
      ) : null}
      {form.techsLoading ? <FormNote>{t("newJob.who.loading")}</FormNote> : null}
      <TeamCard people={people} days={days} />
      {view.techs === null && view.can.canList && !form.techsLoading ? (
        <NoTechs form={form} />
      ) : null}
    </>
  );
}

function techRow(
  row: TechRow,
  {
    days,
    isPicked,
    onTap,
    isAsked,
    isOfferOnly,
  }: Pick<Props, "isPicked" | "onTap"> & { days: Days; isAsked: boolean; isOfferOnly: boolean },
): ReactElement {
  const { tech, short } = row;
  const own = { name: short, avatar: tech.name, day: days.dayOf(tech.id) };
  if (isAsked) {
    return <TeamRow key={tech.id} {...own} word={t("newJob.asked.asked")} tone="neutral" />;
  }
  return (
    <TeamRow
      key={tech.id}
      {...own}
      {...wordOf(row, days)}
      checked={isPicked(row)}
      disabled={isOfferOnly && row.state === "off"}
      onPress={() => onTap(tech)}
    />
  );
}

/** Always the last one: the person who makes the job. */
function ownRow(
  { team }: Fields,
  days: Days,
  { isOff, onPress }: NonNullable<Props["take"]>,
): ReactElement {
  const until = days.untilOf(team.userId);
  return (
    <TeamRow
      key="me"
      name={t("newJob.page.me")}
      avatar={team.userName ?? t("newJob.goes.you")}
      word={until ? days.busy(until) : days.isRead ? t("newJob.page.free") : ""}
      tone={until ? "warning" : "good"}
      day={days.dayOf(team.userId)}
      button={{
        label: t("newJob.page.take"),
        spoken: t("newJob.page.me"),
        onPress,
        disabled: isOff,
      }}
    />
  );
}

/** Rows with their lines, and the hours under the last one. */
export function TeamCard({
  people,
  days,
}: {
  people: readonly ReactElement[];
  days: Pick<Days, "hours">;
}) {
  if (people.length === 0) return null;
  return (
    <GroupCard>
      {people.slice(0, -1)}
      {/* The hours belong to the last line, with no line between them. */}
      <View key="last">
        {people.at(-1)}
        {days.hours.length > 0 ? <TeamHours hours={days.hours} /> : null}
      </View>
    </GroupCard>
  );
}

const NoTechs = ({ form }: { form: Fields }) => (
  <>
    <FormNote tone="error">{t("newJob.who.failed")}</FormNote>
    <Button variant="secondary" size="sm" style={START} onPress={form.zone.readAgain}>
      {t("newJob.retry")}
    </Button>
  </>
);

const START = { alignSelf: "flex-start" } as const;
