import { createFeedbackSteps, versionToSend } from "@jovi/shared";
import { useState } from "react";
import { getApi } from "../../../api";
import { appBuild } from "../../../build-info";
import { getWebAuth, useBusinesses } from "../../auth";
import { viewAllBusiness } from "../../ui";
import { browserName } from "../help";
import { useSteps } from "./use-steps";

/** Send feedback (B328) for the business on screen, by whoever opened the page. */
export function useFeedback() {
  const businessId = viewAllBusiness(useBusinesses());
  const [steps] = useState(() => {
    const { version, commit } = appBuild();
    const { sessionRun } = getWebAuth();
    const run = sessionRun.current();
    return createFeedbackSteps({
      api: getApi(),
      screen: "settings/help",
      appVersion: versionToSend(version, commit),
      device: browserName(navigator.userAgent),
      newKey: () => crypto.randomUUID(),
      isSamePerson: () => sessionRun.current() === run,
    });
  });
  const feedback = useSteps(steps);
  const send = () => (businessId ? steps.send(businessId) : Promise.resolve());
  return { feedback, setText: steps.setText, send };
}
