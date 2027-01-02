import { useQuery } from "@tanstack/react-query";
import { api, useSignedIn } from "../../auth";
import { useAppActive } from "../../shell";
import { insightsAccess, monthSoFar, ownerMonthOptions, readOf } from "../insights";

/** "$6,420 this month", for the row in More: the page's first number, from the page's own read. */
export function useMonthSoFar(): string | null {
  const signedIn = useSignedIn();
  const access = insightsAccess(signedIn?.businesses ?? {});
  const query = useQuery(
    ownerMonthOptions({
      call: api.call,
      userId: signedIn?.userId ?? "",
      businessId: access?.businessId ?? "",
      canOpen: access !== null,
      isFront: useAppActive(),
      month: null,
      techId: null,
    }),
  );
  return access ? monthSoFar(readOf(query)) : null;
}
