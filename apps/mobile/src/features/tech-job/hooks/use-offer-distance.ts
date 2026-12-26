// About how far an open offer is (B62). Rules live in ../offer.ts (offerMiles): never asks for
// location, off unless the business turned it on (B802), one reading, any failure shows no distance. The point goes only in the POST body.
import { measureOfferDistance } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../auth";
import { offerMiles } from "../offer";
import { useLocation } from "./use-location";

export function useOfferDistance(businessId: string, jobId: string, enabled: boolean) {
  const location = useLocation();
  const distance = useQuery({
    queryKey: ["offer-distance", businessId, jobId],
    enabled: enabled && location.isOn(businessId),
    // One reading per screen visit: the phone moves, so the answer is never kept for long.
    staleTime: 0,
    gcTime: 0,
    retry: false,
    queryFn: () =>
      offerMiles(location.phoneFor(businessId), (from) =>
        api.call(measureOfferDistance, { params: { jobId }, body: { businessId, from } }),
      ),
  });
  return distance.data ?? null;
}
