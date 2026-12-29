// Cancel the chosen jobs? (B927): asked once for all of them. Those that were refused stay in it.
import { Button, Dialog, FormNote } from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { CancelJobsView } from "../hooks/use-cancel-jobs";
import { CancelReasons } from "./CancelReasons";

/** The first way back into the list: the box over it, else its first job. */
const listStart = () =>
  document.querySelector<HTMLElement>('.jobs-days [role="checkbox"]') ??
  document.querySelector<HTMLElement>(".jobs-days button");

export function CancelJobsCheck({ cancel }: { cancel: CancelJobsView }) {
  const count = cancel.jobs.length;
  return (
    <Dialog
      role="alertdialog"
      open={cancel.isOpen}
      onOpenChange={(next) => {
        if (!next) cancel.onClose();
      }}
      returnTo={() => (cancel.isDone() ? listStart() : null)}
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
