// How many notices are new, for the bell on Today (B823). The API has no count: it is of the newest page.
import { isRefused, listNotifications, orRefused } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { api, valueOrThrow } from "../../auth";
import { useAppActive } from "../../shell";

const MINUTE = 60_000;

/** 0 while nothing is read, and once the read is refused. Asked each minute while its page shows. */
export function useUnread(): number {
  const isFocused = useIsFocused();
  const isShown = useAppActive() && isFocused;
  const { data } = useQuery({
    // Under the inbox's key: a notice read there is asked again here.
    queryKey: ["notifications", "unread"],
    queryFn: () =>
      orRefused(async () => {
        const { items } = valueOrThrow(await api.call(listNotifications, { query: {} }));
        return items.filter(({ readAt }) => readAt === null).length;
      }),
    enabled: isShown,
    refetchInterval: ({ state }) => (isShown && !isRefused(state.data) ? MINUTE : false),
    staleTime: 0,
  });
  return data === undefined || isRefused(data) ? 0 : data;
}
