// Settle-up day (B195): the day Money shows, the sheet's pick and its save. Rules in
// ../settle-up-day.ts. The pick lives only while the sheet is open.
import { isRefused } from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { api } from "../../auth";
import { detailsKey, detailsOptions } from "../read";
import { type SettleUpSaveOutcome, saveSettleUpDay } from "../settle-up-day";

const call: typeof api.call = (route, input) => api.call(route, input);

/** A business's settle-up weekday for another feature (Money, B381); undefined until it is read. */
export function useSettleUpWeekday(businessId: string | null): number | undefined {
  const { data } = useQuery({
    ...detailsOptions(api.call, businessId ?? ""),
    enabled: businessId !== null,
  });
  return data && !isRefused(data) ? data.settleUp.weekday : undefined;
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
