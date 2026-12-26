import { Button, Dialog, FormNote, pageHeading } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import type { SettleView } from "../hooks/use-settle";

/** Money's confirm step (`SettleConfirm`) as a check over a page that has no open tech (B670). */
export function SettleCheck({ settle, canSend }: { settle: SettleView; canSend: boolean }) {
  return settle.confirming ? (
    <Check settle={settle} words={settle.confirming.words} canSend={canSend} />
  ) : null;
}

function Check({
  settle,
  words,
  canSend,
}: {
  settle: SettleView;
  words: NonNullable<SettleView["confirming"]>["words"];
  canSend: boolean;
}) {
  const [opener] = useState(() => document.activeElement);
  return (
    <Dialog
      role="alertdialog"
      open
      onOpenChange={(open) => {
        if (!open) settle.cancel();
      }}
      // A settled tech leaves the list with their button.
      returnTo={() => (opener?.isConnected ? null : pageHeading())}
      title={words.title}
      description={words.body}
      footer={
        <>
          <Button variant="secondary" onClick={() => settle.cancel()}>
            {words.cancel}
          </Button>
          <Button disabled={!canSend || settle.sending} onClick={() => settle.confirm()}>
            {settle.failed ? t("ui.error.retry") : words.confirm}
          </Button>
        </>
      }
    >
      {settle.failed ? <FormNote tone="error">{settle.failed}</FormNote> : null}
    </Dialog>
  );
}
