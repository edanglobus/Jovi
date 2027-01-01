// Who has a job, and who else can take it, in its row (Today B904, Jobs B910). The list is asked when it opens: who is free
// changes all day.
import { type Calendar, type FreeTech, isFreeTech, soonestFirst, whenFree } from "@jovi/shared";
import { Button, TechCell, type TechChoice } from "@jovi/ui/web";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "../../../i18n";
import { techRow, timeText } from "../../ui";
import { readFreeTechs } from "../api";
import type { GiveTo } from "../hooks/use-give-job";

/** The part of a row that says who has the job. */
export interface PickRow {
  job: { id: string };
  title: string;
  /** Null: no tech yet. */
  tech: { name: string; shownName: string } | null;
  canGive: boolean;
}

/** Nobody asks themselves, and who is off then would be left out. */
const askable = (techs: readonly FreeTech[], me: string | null) =>
  techs.filter((one) => one.id !== me && one.offUntil === undefined).map(({ id }) => id);

function noteOf(free: { isError: boolean; isPending: boolean }, count: number): string | undefined {
  if (free.isError) return t("jobs.give.techsFailed");
  if (free.isPending) return t("jobs.give.loadingTechs");
  return count === 0 ? t("jobs.give.noTechs") : undefined;
}

const FREE = {
  now: "day.tech.freeNow",
  at: "calendar.assign.freeAt",
  from: "day.tech.freeFrom",
} as const;

/** "Free now", "Free from 11:15 AM": when they can go is the thing to know (B957, picture 35). */
function freeWords(tech: FreeTech, start: string, timeZone: string): string | null {
  const free = whenFree(tech, start, new Date());
  if (!free) return null;
  return t(FREE[free.when], "time" in free ? { time: timeText(free.time, timeZone) } : {});
}

export function TechPick({
  row: { job, title, tech, canGive },
  worksAlone,
  businessId,
  me,
  timeZone,
  calendar,
  isMoving,
  onGive,
  onAsk,
}: {
  row: PickRow;
  /** Nobody else can go: one press takes it. */
  worksAlone: boolean;
  businessId: string;
  me: string | null;
  timeZone: string;
  /** Names the job a tech is busy with. */
  calendar: Calendar | null;
  isMoving: boolean;
  onGive: (to: GiveTo) => void;
  /** Asks them all; the first yes gets it. */
  onAsk: (techIds: string[]) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const client = useQueryClient();
  const queryKey = ["jobs", "free-techs", businessId, job.id];
  const free = useQuery({
    queryKey,
    queryFn: () => readFreeTechs(businessId, job.id),
    enabled: isOpen,
    staleTime: 0,
    gcTime: 0,
  });
  const onOpenChange = (next: boolean) => {
    setIsOpen(next);
    // Names leave memory with the list, and who was free a while ago is never shown again.
    if (!next) client.removeQueries({ queryKey });
  };
  if (!tech && !canGive) return null;
  if (worksAlone && me) {
    return (
      <Button
        variant="soft"
        size="sm"
        aria-label={`${t("day.take")} ${title}`}
        disabled={isMoving}
        onClick={() => onGive({ id: me, name: t("day.you") })}
      >
        {t("day.take")}
      </Button>
    );
  }
  const techs = soonestFirst(free.data?.techs ?? [], me).filter(({ current }) => !current);
  const choices = techs.map((one, index): TechChoice => {
    const isMe = one.id === me;
    return {
      id: one.id,
      name: one.name,
      line:
        freeWords(one, free.data?.start ?? "", timeZone) ??
        techRow(one, { timeZone, jobs: calendar?.jobs ?? [] }).detail,
      ...(isMe && { title: t("jobs.give.takeIt") }),
      ...(index === 0 && techs.length > 1 && isFreeTech(one) && { mark: t("jobs.give.freeFirst") }),
    };
  });
  const note = noteOf(free, choices.length);
  return (
    <TechCell
      tech={tech && { name: tech.name, shownName: tech.shownName }}
      label={
        tech ? t("jobs.give.changeTech", { name: title }) : `${t("jobs.give.assign")} ${title}`
      }
      assign={t("jobs.give.assign")}
      isFixed={!canGive}
      isDisabled={isMoving}
      choices={free.isError ? [] : choices}
      {...(note && { note })}
      {...(!tech && {
        several: {
          label: t("jobs.ask.several"),
          title: t("jobs.ask.title"),
          line: t("jobs.ask.line"),
          ids: askable(techs, me),
          send: (count) => (count ? t("jobs.ask.send", { count }) : t("jobs.ask.none")),
          onSend: onAsk,
        },
      })}
      onOpenChange={onOpenChange}
      onPick={(id) => {
        const picked = techs.find((one) => one.id === id);
        if (picked) onGive({ id, name: picked.name });
      }}
    />
  );
}
