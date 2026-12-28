// One business's board, read while Today is in front (F7, B352). Plain TS, so the rule "a refused
// board leaves the screen" is tested without React.
import {
  type ApiClient,
  type BusinessActions,
  getBoard,
  isRefused,
  orRefused,
  valueOrThrow,
} from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";
import { seesAll } from "../job-routes";
import { refreshEvery } from "./board";

export const boardKey = (businessId: string) => ["board", businessId];

export const boardOptions = (
  api: Pick<ApiClient, "call">,
  businessId: string,
  view: { focused: boolean; appActive: boolean; businesses: BusinessActions },
) =>
  queryOptions({
    queryKey: boardKey(businessId),
    queryFn: () =>
      orRefused(async () => valueOrThrow(await api.call(getBoard, { query: { businessId } }))),
    // Back in front or back on Today: read at once, don't wait for the next tick.
    enabled: view.focused && view.appActive && seesAll(view.businesses[businessId] ?? []),
    refetchInterval: ({ state: { data } }) =>
      refreshEvery({ ...view, errorCode: isRefused(data) ? data.refused : null }),
    staleTime: 0,
    // Names leave memory once the board is off screen.
    gcTime: 0,
  });
