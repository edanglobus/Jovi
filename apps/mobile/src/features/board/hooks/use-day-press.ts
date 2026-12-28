// What a press on the new Today does (B899). A customer's number is not on the board, which is read every few
// seconds: Call customer reads its one job first.
import { type BoardJob, callUrl, getJobDetail } from "@jovi/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Linking } from "react-native";
import { t } from "../../../i18n";
import { api, valueOrThrow } from "../../auth";
import type { DayAct, DayPress } from "../day-look";

async function customerUrl(jobId: string, businessId: string): Promise<string | null> {
  const answer = await api.call(getJobDetail, { params: { jobId }, query: { businessId } });
  const phone = valueOrThrow(answer).job.customer?.phone;
  return phone ? callUrl(phone) : null;
}

export function useDayPress(
  businessId: string,
  onJob: (job: BoardJob) => void,
  onAct: (act: DayAct) => void,
) {
  const [problem, setProblem] = useState<string | null>(null);
  const call = async (findUrl: () => Promise<string | null>) => {
    try {
      const url = await findUrl();
      if (url) await Linking.openURL(url);
      else setProblem(t("day.noPhone"));
    } catch {
      setProblem(t("board.callFailed"));
    }
  };
  const press = (what: DayPress) => {
    setProblem(null);
    if ("href" in what) router.push(what.href);
    else if ("job" in what) onJob(what.job);
    else if ("move" in what || "startNow" in what) onAct(what);
    else if ("url" in what) void call(async () => what.url);
    else void call(() => customerUrl(what.callCustomerOf, businessId));
  };
  return { press, problem };
}
