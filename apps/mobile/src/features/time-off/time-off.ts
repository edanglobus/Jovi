// The team's days off (B624): the read, and their words. Who is off when is shared: `offOn`, `offWithin`.
// Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off
import {
  type ApiClient,
  listTimeOff,
  offDayText,
  orRefused,
  type TimeOff,
  valueOrThrow,
} from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";
import { t } from "../../i18n";

/** Under the team's key: every change of the team reads them again. */
export const timeOffKey = (businessId: string) => ["team", businessId, "timeOff"] as const;

/** A refusal is an answer: TanStack Query keeps the last days off under an error. */
export const timeOffOptions = (options: {
  call: ApiClient["call"];
  businessId: string;
  /** The first day asked for; null: the business's day isn't known yet. */
  from: string | null;
  canRead: boolean;
}) => {
  const { call, businessId, from, canRead } = options;
  return queryOptions({
    queryKey: [...timeOffKey(businessId), from],
    enabled: canRead && from !== null,
    queryFn: () =>
      orRefused(
        async () =>
          valueOrThrow(
            await call(listTimeOff, { params: { businessId }, query: { from: from ?? "" } }),
          ).timeOff,
      ),
    retry: 1,
    staleTime: 0,
    // When people are away from home leaves memory with the page.
    gcTime: 0,
  });
};

/** "Off through Dec 28": the last day is a day off too. */
export const offThroughText = (lastDay: string): string =>
  t("tech.offThrough", { day: offDayText(lastDay) });

/** "Dec 24", or "Dec 24 to Dec 28". */
export const daysOffText = ({ firstDay, lastDay }: TimeOff): string =>
  firstDay === lastDay
    ? offDayText(firstDay)
    : t("tech.offRange", { first: offDayText(firstDay), last: offDayText(lastDay) });
