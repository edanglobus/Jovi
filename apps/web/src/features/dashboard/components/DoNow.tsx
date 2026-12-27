import { Button, Dialog, FormNote } from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { DoNow } from "../hooks/use-do-now";
import type { NowJob } from "../today";

/** Do it now on a row of Today; its name has the row's title, as rows repeat the button. */
export function DoNowButton({ job, onPress }: { job: NowJob; onPress: (job: NowJob) => void }) {
  const button = t("dashboard.doNow");
  return (
    <Button
      variant="secondary"
      size="sm"
      aria-label={t("dashboard.needsYou.buttonFor", { button, title: job.title })}
      onClick={() => onPress(job)}
    >
      {button}
    </Button>
  );
}

function checkWords({ tech, planned }: NowJob, problem: DoNow["problem"]) {
  if (problem === "changed") {
    return { title: t("dashboard.doNow.changed"), body: t("dashboard.doNow.changedBody") };
  }
  if (problem === "busy") {
    return tech
      ? {
          title: t("dashboard.doNow.busy", { name: tech }),
          body: t("dashboard.doNow.busyBody", { name: tech }),
        }
      : { title: t("dashboard.doNow.busySelf"), body: t("dashboard.doNow.busySelfBody") };
  }
  const body = tech
    ? t("dashboard.doNow.bodyTold", { planned, name: tech })
    : t("dashboard.doNow.body", { planned });
  return { title: t("dashboard.doNow.title"), body };
}

/** The check before the planned time becomes now: the time the customer knows is gone after it. */
export function DoNowCheck({ job, problem, isSending, onClose, onSend }: DoNow) {
  if (!job) return null;
  const { title, body } = checkWords(job, problem);
  const isGone = problem === "changed";
  return (
    <Dialog
      role="alertdialog"
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
      description={body}
      footer={
        <>
          <Button variant="secondary" disabled={isSending} onClick={onClose}>
            {t(isGone ? "dashboard.doNow.close" : "dashboard.doNow.keep")}
          </Button>
          {isGone ? null : (
            <Button
              variant="primary"
              loading={isSending}
              loadingLabel={t("working.sending")}
              onClick={onSend}
            >
              {t(problem === "busy" ? "dashboard.doNow.anyway" : "dashboard.doNow")}
            </Button>
          )}
        </>
      }
    >
      {problem === "offline" || problem === "failed" ? (
        <FormNote tone="error">{t(`dashboard.doNow.${problem}`)}</FormNote>
      ) : null}
    </Dialog>
  );
}
