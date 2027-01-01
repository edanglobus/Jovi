// The business's settle-up day for the blue bar (B958); undefined while it is read and for who may not see it.
import { getBusinessDetails, valueOrThrow } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { getApi } from "../../../api";
import { useBusinesses } from "../../auth";
import { moneyKey } from "../api";

export function useSettleDay(businessId: string): number | undefined {
  const canRead = (useBusinesses()[businessId] ?? []).includes("business.manage");
  return useQuery({
    queryKey: [...moneyKey(businessId), "settleDay"],
    // Only the day is kept: the details have the address and the phone.
    queryFn: async () =>
      valueOrThrow(await getApi().call(getBusinessDetails, { params: { businessId } })).business
        .settleUp.weekday,
    enabled: canRead,
  }).data;
}
