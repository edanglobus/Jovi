// About how far an open offer is (B62). Rules live in ../offer.ts (offerMiles): never asks for
// location, one reading, any failure shows no distance. The point goes only in the POST body.
import { measureOfferDistance } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../auth";
import { offerMiles } from "../offer";
import { phoneLocation } from "./phone-location";

export function useOfferDistance(businessId: string, jobId: string, enabled: boolean) {
  const distance = useQuery({
    queryKey: ["offer-distance", businessId, jobId],
    enabled,
    // One reading per screen visit: the phone moves, so the answer is never kept for long.
    staleTime: 0,
    gcTime: 0,
    retry: false,
    queryFn: () =>
      offerMiles(phoneLocation, (from) =>
        api.call(measureOfferDistance, { params: { jobId }, body: { businessId, from } }),
      ),
  });
  return distance.data ?? null;
}
