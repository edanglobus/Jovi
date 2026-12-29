// The F4 question before a close: the parts cost more than the job.
import { Dialog } from "@jovi/ui";
import { t } from "../../../i18n";
import type { ClosePage } from "../hooks/use-close-page";

export function PartsConfirm({ page }: { page: ClosePage }) {
  return (
    <Dialog
      visible={page.asksConfirm}
      title={t("close.partsConfirmTitle")}
      body={t("close.partsConfirmBody")}
      main={{ label: t("close.partsConfirmYes"), onPress: () => page.onConfirm(true) }}
      second={{ label: t("close.cancel"), onPress: () => page.onConfirm(false) }}
      onClose={() => page.onConfirm(false)}
    />
  );
}
