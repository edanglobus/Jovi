// Settle-up day (B195): the Me row's read of the business, the sheet's pick and its save. Rules
// in ../settle-up-day.ts. The pick lives only while the sheet is open.
import { getBusinessDetails } from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { api, useSignedIn, valueOrThrow } from "../../auth";
import {
  type SettleUpSaveOutcome,
  saveSettleUpDay,
  settleUpBusiness,
  settleUpRow,
} from "../settle-up-day";

const detailsKey = (businessId: string | null) => ["businessDetails", businessId] as const;

const call: typeof api.call = (route, input) => api.call(route, input);

/** One business's details. One key, so a day saved in the sheet shows wherever it is read. */
const useDetails = (businessId: string | null) =>
  useQuery({
    queryKey: detailsKey(businessId),
    enabled: businessId !== null,
    queryFn: async () =>
      valueOrThrow(await api.call(getBusinessDetails, { params: { businessId: businessId ?? "" } }))
        .business,
  });

/** A business's settle-up weekday for another feature (Money, B381); undefined until it is read. */
export const useSettleUpWeekday = (businessId: string | null): number | undefined =>
  useDetails(businessId).data?.settleUp.weekday;

/** The Me row: the business with business.manage, its details, and a hide after 403 or 404. */
export function useSettleUpRow() {
  const signedIn = useSignedIn();
  const businesses = signedIn?.businesses ?? {};
  const businessId = settleUpBusiness(businesses);
  const [hidden, setHidden] = useState(false);
  const details = useDetails(businessId);
  return {
    row: hidden ? null : settleUpRow(businesses, details.data),
    business: details.data,
    hide: () => setHidden(true),
  };
}

export function useSettleUpSave(businessId: string, saved: number) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState(saved);
  const [outcome, setOutcome] = useState<SettleUpSaveOutcome | null>(null);
  const [saving, setSaving] = useState(false);
  // Stops a second tap before React shows `saving`.
  const savingRef = useRef(false);

  const save = async (): Promise<SettleUpSaveOutcome | null> => {
    if (savingRef.current) return null;
    savingRef.current = true;
    setSaving(true);
    try {
      const done = await saveSettleUpDay({
        call,
        businessId,
        saved,
        picked,
        forget: (queryKey) => queryClient.invalidateQueries({ queryKey: [...queryKey] }),
      });
      if (done.kind === "saved") {
        await queryClient.invalidateQueries({ queryKey: detailsKey(businessId) });
      }
      setOutcome(done);
      return done;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return { picked, pick: setPicked, outcome, saving, save };
}
