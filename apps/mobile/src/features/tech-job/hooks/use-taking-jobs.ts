// The "You are taking jobs" rows of Today, one read per business where the person takes jobs. Rules
// live in ../taking-jobs.ts.
import type { BusinessActions } from "@jovi/shared";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useState } from "react";
import { t } from "../../../i18n";
import { api, useSignedIn } from "../../auth";
import { useAppActive, useBusinessNames } from "../../shell";
import { availabilityFlow, availabilityOptions, takingRows, takingSwitches } from "../taking-jobs";

const acceptsIn = (businesses: BusinessActions): string[] =>
  Object.keys(businesses)
    .filter((id) => businesses[id]?.includes("job.accept"))
    .sort();

function useAvailabilities() {
  const signedIn = useSignedIn();
  const userId = signedIn?.userId ?? "";
  const view = { focused: useIsFocused(), appActive: useAppActive() };
  const ids = acceptsIn(signedIn?.businesses ?? {});
  const names = useBusinessNames(userId, ids.length > 1);
  const reads = useQueries({
    queries: ids.map((businessId) => availabilityOptions(api, { userId, businessId }, view)),
  });
  return ids.map((businessId, index) => ({
    businessId,
    name:
      names?.find(({ id }) => id === businessId)?.name ??
      t("money.businessNumber", { number: index + 1 }),
    data: reads[index]?.data,
  }));
}

export const useTakingJobs = (now: { hasOffer: boolean; hasNextJob: boolean }) =>
  takingRows(useAvailabilities(), now);

/** Every business's row in the new look (B900). */
export const useTakingSwitches = (isQuiet: boolean) => takingSwitches(useAvailabilities(), isQuiet);

/** One row's switch. */
export function useTakingSwitch(businessId: string) {
  const client = useQueryClient();
  const userId = useSignedIn()?.userId ?? "";
  const [flow] = useState(() => availabilityFlow({ api, client, userId, businessId }));
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const press = async (available: boolean) => {
    setSending(true);
    setFailed(null);
    const outcome = await flow.press(available);
    if (outcome.kind === "busy") return;
    setSending(false);
    if (outcome.kind === "failed") setFailed(outcome.line);
  };
  return { sending, failed, press: (available: boolean) => void press(available) };
}
