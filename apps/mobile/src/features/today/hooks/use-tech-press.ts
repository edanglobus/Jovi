// What a press on a tech's new Today does (B900).
import { router } from "expo-router";
import { useState } from "react";
import { Linking } from "react-native";
import { t } from "../../../i18n";
import type { NowJob } from "../../do-now";
import type { JobMove } from "../../job-steps";
import { openDirections } from "../../map-apps";
import type { TechPress } from "../../tech-job";

export function useTechPress(onStartNow: (job: NowJob) => void, onMove: (move: JobMove) => void) {
  const [problem, setProblem] = useState<string | null>(null);
  const press = (what: TechPress) => {
    setProblem(null);
    if ("href" in what) router.push(what.href);
    else if ("startNow" in what) onStartNow(what.startNow);
    else if ("move" in what) onMove(what.move);
    else if ("directionsTo" in what) {
      void openDirections(what.directionsTo, () => setProblem(t("techJob.linkFailed")));
    } else {
      Linking.openURL(what.url).catch(() => setProblem(t("board.callFailed")));
    }
  };
  return { press, problem };
}
