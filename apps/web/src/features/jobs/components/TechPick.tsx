// Who has a job, and who else can take it, in its row (Today B904, Jobs B910). The list is asked when it opens: who is free
// changes all day.
import { type Calendar, freeFirst, isFreeTech } from "@jovi/shared";
import { Button, TechCell, type TechChoice } from "@jovi/ui/web";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "../../../i18n";
import { techRow } from "../../ui";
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

export function TechPick({
  row: { job, title, tech, canGive },
  worksAlone,
  businessId,
  me,
  timeZone,
  calendar,
  isMoving,
  onGive,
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
  const others = freeFirst(free.data?.techs ?? []).filter(({ current }) => !current);
  // "I'll take it" is last in every list of who can go.
  const techs = [...others.filter(({ id }) => id !== me), ...others.filter(({ id }) => id === me)];
  const choices = techs.map((one, index): TechChoice => {
    const isMe = one.id === me;
    return {
      id: one.id,
      name: one.name,
      line: techRow(one, { timeZone, jobs: calendar?.jobs ?? [] }).detail,
      ...(isMe && { title: t("jobs.give.takeIt") }),
      ...(index === 0 && !isMe && isFreeTech(one) && { mark: t("jobs.give.freeFirst") }),
    };
  });
  const note = free.isError
    ? t("jobs.give.techsFailed")
    : free.isPending
      ? t("jobs.give.loadingTechs")
      : choices.length === 0
        ? t("jobs.give.noTechs")
        : undefined;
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
      onOpenChange={onOpenChange}
      onPick={(id) => {
        const picked = techs.find((one) => one.id === id);
        if (picked) onGive({ id, name: picked.name });
      }}
    />
  );
}
