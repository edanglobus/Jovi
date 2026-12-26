// The question over the estimate page before it is emailed (B485).
import { Dialog } from "@jovi/ui";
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
      main={{ label: t("priced.confirm"), onPress: flow.confirm, loading: isBusy }}
      second={{ label: t("priced.cancel"), onPress: flow.cancel, disabled: isBusy }}
      onClose={flow.cancel}
    />
  );
}
