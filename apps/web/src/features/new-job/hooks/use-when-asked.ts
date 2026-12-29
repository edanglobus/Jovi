// What When says in the new look (B908). A free spot changes the job's time but not what was asked, so the spots
// of the others stay where they were.
import { todayIn } from "@jovi/shared";
import { useState } from "react";
import type { NewJobDraft } from "../form";
import { type DayTime, dayTimeOf, noDayTime, scheduledAtOf } from "../when";
import {
  atTime,
  NOW_PART,
  type WhenPart,
  type WhenPick,
  whenChoicesOf,
  whenPicked,
} from "../when-choices";
import type { NewJobForm } from "./use-new-job";

const partOf = ({ when, scheduledAt }: NewJobDraft): WhenPart => ({ when, scheduledAt });

export function useWhenAsked({ draft, update, zone }: NewJobForm, now: Date) {
  const { timeZone } = zone;
  const part = partOf(draft);
  const [asked, setAsked] = useState<WhenPart>(part);
  // Half a pick (a day with no time yet) is no time to send, so it lives here, not in the draft.
  const [half, setHalf] = useState<DayTime>(noDayTime);
  // A kept draft with a time still to pick opens on it.
  const [isOther, setOther] = useState(part.when !== "now" && part.scheduledAt === null);
  const choices = whenChoicesOf(part, now, timeZone);
  const set = (next: WhenPart) => {
    setAsked(next);
    update({ ...draft, ...next });
  };
  return {
    now,
    part,
    asked,
    choices,
    picked: isOther ? ("other" as const) : whenPicked(choices, part),
    /** The day and time under Other time. */
    shown: dayTimeOf(draft.scheduledAt, timeZone) ?? half,
    isOther,
    /** Picked under Other time, before its time is: the day beside the form shows it already. */
    openDay: isOther && part.scheduledAt === null && half.day !== "" ? half.day : null,
    pick: (value: WhenPick | null) => {
      const choice = choices.find((one) => one.value === value);
      if (!choice) return;
      setOther(choice.part === null);
      if (choice.part) return set(choice.part);
      setHalf(timeZone ? { ...noDayTime, day: todayIn(new Date(), timeZone) } : noDayTime);
      set({ ...NOW_PART, when: "scheduled" });
    },
    pickTime: (next: DayTime) => {
      setHalf(next);
      const scheduledAt = timeZone ? scheduledAtOf(next, timeZone) : null;
      set(scheduledAt === null ? { when: "scheduled", scheduledAt } : atTime(scheduledAt));
    },
    /** From a free spot: only the job moves. */
    land: (next: WhenPart) => {
      setOther(false);
      return next;
    },
  };
}

export type WhenAsked = ReturnType<typeof useWhenAsked>;
