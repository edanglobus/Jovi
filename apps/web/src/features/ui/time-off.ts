// The team's days off (B624), read once for the Team page and the calendar. Undefined while it loads,
// after a failure and without the action: then no day off shows and the rest works.
// Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off
import { listTimeOff, offDayText, type TimeOff, valueOrThrow } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { getApi } from "../../api";
import { t } from "../../i18n";

const readTimeOff = async (businessId: string, from: string) =>
  valueOrThrow(await getApi().call(listTimeOff, { params: { businessId }, query: { from } }))
    .timeOff;

/**
 * `businessId`: one whose days off the person may read (`job.view_all`); null asks nothing. `from`: a day
 * of the business, null while its zone isn't known. Under the team's key, so its changes
 * read it again.
 */
export function useTimeOff(input: { businessId: string | null; from: string | null }): {
  timeOff: TimeOff[] | undefined;
  isFailed: boolean;
  retry: () => void;
} {
  const { businessId, from } = input;
  const query = useQuery({
    queryKey: ["team", businessId, "timeOff", from],
    queryFn: () => readTimeOff(businessId as string, from as string),
    enabled: businessId !== null && from !== null,
    staleTime: 0,
    // When people are away from home leaves memory with the page.
    gcTime: 0,
  });
  return {
    timeOff: query.data,
    isFailed: query.isError && !query.data,
    retry: () => void query.refetch(),
  };
}

/** "Off through Dec 28": the last day is a day off too. */
export const offThroughText = (lastDay: string): string =>
  t("tech.offThrough", { day: offDayText(lastDay) });

/** "Dec 24", or "Dec 24 to Dec 28". */
export const daysOffText = ({
  firstDay,
  lastDay,
}: Pick<TimeOff, "firstDay" | "lastDay">): string =>
  firstDay === lastDay
    ? offDayText(firstDay)
    : t("tech.offRange", { first: offDayText(firstDay), last: offDayText(lastDay) });
