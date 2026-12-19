// The tech's job offers on Today, from their notifications (B21). One row per job.
import { listNotifications } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, valueOrThrow } from "../../auth";
import { offerRows } from "../offer";

export const offersKey = ["techOffers"];

export function useOfferList() {
  return useQuery({
    queryKey: offersKey,
    queryFn: async () => offerRows(valueOrThrow(await api.call(listNotifications, {})).items),
  });
}
