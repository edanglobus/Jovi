// Confirm settlement (design owner-companion-balances), on the Money tab and on a tech's balance.
// After a failure the main button is Try again.
import { Dialog } from "@jovi/ui";
import { t } from "../../../i18n";
import type { useSettle } from "../hooks/use-settle";

export function SettleConfirm({
  settle,
  canSend = true,
}: {
  settle: ReturnType<typeof useSettle>;
  /** False on a saved list: the balance may have changed since. */
  canSend?: boolean;
}) {
  const { dialog, cancel, confirm } = settle;
  const failed = dialog?.failed ?? null;
  return (
    <Dialog
      visible={dialog !== null}
      title={dialog?.words.title ?? ""}
      body={dialog?.words.body ?? ""}
      failed={failed}
      main={{
        label: failed ? t("money.retry") : (dialog?.words.confirm ?? ""),
        disabled: !canSend,
        loading: dialog?.sending ?? false,
        onPress: () => void confirm(),
      }}
      second={{ label: dialog?.words.cancel ?? "", onPress: cancel }}
      onClose={cancel}
    />
  );
}
