// "You are taking jobs" on a tech's Today (B352, design/v4/empty-states/phone-tech-today.png): when a
// business's row shows, and the one send of its switch. The API keeps the answer (F17, B75).
import {
  type ApiClient,
  type Availability,
  codeOf,
  getAvailability,
  isGoneCode,
  isRefused,
  orRefused,
  type Refused,
  setAvailability,
  valueOrThrow,
} from "@jovi/shared";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { t } from "../../i18n";

type Api = Pick<ApiClient, "call">;

interface Whose {
  userId: string;
  businessId: string;
}

/** With the person: an answer that comes after sign out must not reach the next one. */
const keyOf = ({ userId, businessId }: Whose) => ["availability", userId, businessId] as const;

export const availabilityOptions = (
  api: Api,
  { userId, businessId }: Whose,
  view: { focused: boolean; appActive: boolean },
) =>
  queryOptions({
    queryKey: keyOf({ userId, businessId }),
    queryFn: (): Promise<Availability | Refused> =>
      orRefused(
        async () =>
          valueOrThrow(await api.call(getAvailability, { query: { businessId } })).availability,
      ),
    enabled: view.focused && view.appActive,
    staleTime: 0,
    gcTime: 0,
  });

interface AvailabilityRead {
  businessId: string;
  name: string;
  data: Availability | Refused | undefined;
}

export interface TakingRow {
  businessId: string;
  title: string;
  on: boolean;
}

const TITLES = {
  on: { one: "techToday.taking", named: "techToday.takingFrom" },
  off: { one: "techToday.notTaking", named: "techToday.notTakingFrom" },
} as const;

/** While there is nothing to do; a business that is off always, so nobody gets stuck off. */
export function takingRows(
  reads: readonly AvailabilityRead[],
  { hasOffer, hasNextJob }: { hasOffer: boolean; hasNextJob: boolean },
): TakingRow[] {
  const isWaiting = !hasOffer && !hasNextJob;
  return reads.flatMap(({ businessId, name, data }) => {
    if (data === undefined || isRefused(data)) return [];
    const on = data.available;
    if (on && !isWaiting) return [];
    const titles = TITLES[on ? "on" : "off"];
    const title = reads.length > 1 ? t(titles.named, { name }) : t(titles.one);
    return [{ businessId, title, on }];
  });
}

/** In the new look each business always has its row (B900). `isQuiet`: nothing left to do today. */
export function takingSwitches(
  reads: readonly AvailabilityRead[],
  isQuiet: boolean,
): (TakingRow & { line: string; offTitle: string })[] {
  return reads.flatMap(({ businessId, name, data }) => {
    if (data === undefined || isRefused(data)) return [];
    const on = data.available;
    return [
      {
        businessId,
        on,
        title: reads.length > 1 ? t("techDay.takingFrom", { name }) : t("techDay.taking"),
        offTitle: reads.length > 1 ? t("techDay.offTitleFrom", { name }) : t("techDay.offTitle"),
        line: t(!on ? "techDay.notTaking" : isQuiet ? "techDay.takingQuiet" : "techDay.takingLine"),
      },
    ];
  });
}

export type SwitchOutcome =
  | { kind: "saved" }
  /** A press is already on its way. */
  | { kind: "busy" }
  | { kind: "failed"; line: string };

/**
 * One business's switch. Not a TanStack mutation (as hideFlow), so nothing waits offline to be sent
 * later. The row follows the API's answer, not the press.
 */
export function availabilityFlow({
  api,
  client,
  userId,
  businessId,
}: Whose & {
  api: Api;
  client: QueryClient;
}) {
  const queryKey = keyOf({ userId, businessId });
  let busy = false;

  async function hold(answer: Availability | Refused) {
    // A read already on its way would bring the old answer back.
    await client.cancelQueries({ queryKey });
    client.setQueryData<Availability | Refused>(queryKey, answer);
  }

  return {
    async press(available: boolean): Promise<SwitchOutcome> {
      if (busy) return { kind: "busy" };
      busy = true;
      try {
        const body = { businessId, available };
        await hold(valueOrThrow(await api.call(setAvailability, { body })).availability);
        return { kind: "saved" };
      } catch (error) {
        const code = codeOf(error);
        // Not theirs any more: the row goes.
        if (code !== null && isGoneCode(code)) await hold({ refused: code });
        const isOffline = code === "service_unavailable";
        return {
          kind: "failed",
          line: t(isOffline ? "techJob.offline" : "techToday.switchFailed"),
        };
      } finally {
        busy = false;
      }
    },
  };
}
