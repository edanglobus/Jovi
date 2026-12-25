// The two questions over the estimate page (B485): before it is emailed, and before unsaved text is lost.
import { Dialog } from "@jovi/ui";
import { usePreventRemove } from "expo-router";
import { useState } from "react";
import { t } from "../../../i18n";
import type { EstimateFlow, EstimatePageView } from "../estimate-flow";
import { checkWords } from "../estimate-view";

export function SendCheck({
  view: { check, busy },
  flow,
}: {
  view: EstimatePageView;
  flow: EstimateFlow;
}) {
  if (check?.kind !== "send") return null;
  const isBusy = busy !== null;
  return (
    <Dialog
      visible
      {...checkWords(check)}
      failed={check.problem}
      main={{ label: t("estimates.confirm"), onPress: flow.confirm, loading: isBusy }}
      second={{ label: t("estimates.cancel"), onPress: flow.cancel, disabled: isBusy }}
      onClose={flow.cancel}
    />
  );
}

/** Holds up Back, the swipe and Android's back while something is unsaved. Signing out is never held up. */
export function LeaveCheck({ hasUnsaved }: { hasUnsaved: boolean }) {
  const [held, setHeld] = useState<{ goOn: () => void } | null>(null);
  const [isLeaving, setLeaving] = useState(false);
  usePreventRemove(hasUnsaved && !isLeaving, ({ repeat }) => setHeld({ goOn: repeat }));
  if (!held) return null;
  const stay = () => setHeld(null);
  return (
    <Dialog
      visible
      title={t("estimates.leave")}
      body={t("estimates.leaveBody")}
      main={{ label: t("estimates.stay"), onPress: stay }}
      second={{
        label: t("estimates.leaveAnyway"),
        danger: true,
        onPress: () => {
          // Off first, or the page would ask again.
          setLeaving(true);
          setHeld(null);
          held.goOn();
        },
      }}
      onClose={stay}
    />
  );
}
