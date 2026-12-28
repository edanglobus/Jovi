// History of a job's page (B902): what happened, newest first, in a sentence with who did it. A person who left has no
// name (the API gives none), so the step says it alone.
import { firstNameOf, type JobTimelineEntry, STEP_LOOK, type StepColor } from "@jovi/shared";
import type { HistoryEvent } from "@jovi/ui";
import { t } from "../../i18n";
import { timeOrDay, type Zone } from "./when";

type To = JobTimelineEntry["toStatus"];

const COLORS: Record<To, StepColor> = {
  new: STEP_LOOK.needs_tech.color,
  offered: STEP_LOOK.offered.color,
  accepted: STEP_LOOK.accepted.color,
  on_the_way: STEP_LOOK.on_the_way.color,
  arrived: STEP_LOOK.arrived.color,
  done: STEP_LOOK.done.color,
  canceled: STEP_LOOK.late.color,
};

/** Who accepted is who pressed: the tech, or the person in the office who gave it to them. */
function accepted(byName: string | null, techName: string | null, isLast: boolean): string {
  const name = firstNameOf(byName);
  if (!name) return t("status.accepted");
  if (byName === techName) return t("jobPage.history.saidYes", { name });
  const tech = firstNameOf(techName);
  return isLast && tech
    ? t("jobPage.history.gave", { name, tech })
    : t("jobPage.history.accepted", { name });
}

function titleOf(entry: JobTimelineEntry, techName: string | null, isLast: boolean): string {
  const { fromStatus, toStatus, byName } = entry;
  const name = firstNameOf(byName);
  if (fromStatus === null) {
    return name ? t("jobPage.history.added", { name }) : t("jobPage.history.addedNoName");
  }
  switch (toStatus) {
    case "new":
      return t("pastJob.timeline.backToNew");
    case "offered":
      return t("jobPage.history.sent");
    case "accepted":
      return accepted(byName, techName, isLast);
    default:
      return name ? t(`jobPage.history.${toStatus}`, { name }) : t(`status.${toStatus}`);
  }
}

/** `techName`: who has the job now. */
export function historyEvents(
  timeline: readonly JobTimelineEntry[],
  techName: string | null,
  zone: Zone,
): HistoryEvent[] {
  const last = timeline.findLastIndex(({ toStatus }) => toStatus === "accepted");
  return timeline
    .map((entry, index) => ({
      key: `${index}`,
      title: titleOf(entry, techName, index === last),
      time: timeOrDay(entry.at, zone),
      color: entry.fromStatus === null ? COLORS.new : COLORS[entry.toStatus],
    }))
    .reverse();
}
