// A tech's open offers on Today, across their businesses (B376, B352).
import { type ApiClient, listMyOffers, orRefused, valueOrThrow } from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";

const OFFERS_REFRESH_MS = 15_000;

/** Every person's read of their offers: invalidate with it. */
export const offersKey = ["techOffers"];

export const offersOptions = (
  api: Pick<ApiClient, "call">,
  userId: string,
  view: { focused: boolean; appActive: boolean },
) =>
  queryOptions({
    queryKey: [...offersKey, userId],
    queryFn: () => orRefused(async () => valueOrThrow(await api.call(listMyOffers, {}))),
    // Back in front: read at once, so an offer answered on its page is off Today.
    enabled: view.focused && view.appActive,
    refetchInterval: OFFERS_REFRESH_MS,
    staleTime: 0,
    gcTime: 0,
  });
