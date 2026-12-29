// Cancel the chosen jobs? (B927): asked once for all of them. Those that were refused stay in it.
import { Button, Dialog, FormNote } from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { CancelJobsView } from "../hooks/use-cancel-jobs";
import { CancelReasons } from "./CancelReasons";

/** The bar that asked goes when nothing is chosen any more. The list itself stays, whatever is left in it. */
const backTo = (isDone: boolean) =>
  isDone || !document.querySelector(`.jobs-days [aria-label="${t("jobs.choose.bar")}"]`)
    ? document.querySelector<HTMLElement>(".jobs-days")
    : null;

export function CancelJobsCheck({ cancel }: { cancel: CancelJobsView }) {
  const count = cancel.jobs.length;
  return (
    <Dialog
      role="alertdialog"
      open={cancel.isOpen}
      onOpenChange={(next) => {
        if (!next) cancel.onClose();
      }}
      returnTo={() => backTo(cancel.isDone())}
      title={t("jobs.choose.cancelTitle", { count })}
      description={t("jobs.choose.cancelLine")}
      footer={
        <>
          <Button variant="secondary" disabled={cancel.sending} onClick={cancel.onClose}>
            {t("jobs.choose.keep")}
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
