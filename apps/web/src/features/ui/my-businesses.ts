// The caller's businesses with their names: the sidebar's card and a job's close form (B321, moved
// down from the shell), one read for both.
import { listMyBusinesses, valueOrThrow } from "@jovi/shared";
import { getApi } from "../../api";

const FIVE_MINUTES = 5 * 60 * 1000;

export const myBusinessesQuery = {
  queryKey: ["shell", "businesses"] as const,
  queryFn: async () => valueOrThrow(await getApi().call(listMyBusinesses, {})),
  staleTime: FIVE_MINUTES,
};
