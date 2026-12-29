// Cancel the chosen jobs? (B927): asked once for all of them. Those that were refused stay in it.
import { Button, Dialog, FormNote } from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { CancelJobsView } from "../hooks/use-cancel-jobs";
import { CancelReasons } from "./CancelReasons";

/** What asked goes when its jobs do. The list itself stays, whatever is left in it. */
const backTo = (canReturn: boolean) =>
  canReturn ? null : document.querySelector<HTMLElement>(".jobs-days");

export function CancelJobsCheck({ cancel }: { cancel: CancelJobsView }) {
  const count = cancel.jobs.length;
  return (
    <Dialog
      role="alertdialog"
      open={cancel.isOpen}
      onOpenChange={(next) => {
        if (!next) cancel.onClose();
      }}
      returnTo={() => backTo(cancel.canReturn())}
      title={t("jobs.choose.cancelTitle", { count })}
      description={t("jobs.choose.cancelLine", { count })}
      footer={
        <>
          <Button variant="secondary" disabled={cancel.sending} onClick={cancel.onClose}>
            {t("jobs.choose.keep", { count })}
          </Button>
          <Button
            variant="destructive"
            disabled={!cancel.sendable}
            loading={cancel.sending}
            onClick={cancel.onSend}
          >
            {t("jobs.choose.cancelSend", { count })}
          </Button>
        </>
      }
    >
      <CancelReasons {...cancel} />
      {cancel.hasFailed ? (
        <FormNote tone="error">
          {t("jobs.choose.cancelFailed", {
            jobs: cancel.jobs.map(({ title }) => title).join(", "),
          })}
        </FormNote>
      ) : null}
    </Dialog>
  );
}
