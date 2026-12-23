// The end of New job: what the draft or the last send said, and the buttons for it.
import { Button, Dialog } from "@jovi/ui/web";
import { useEffect, useRef } from "react";
import { personName, t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";

/** What the last send left to say, or null. */
function outcomeLine({ outcome, errors, who }: NewJobForm): string | null {
  const isAssign = who.who === "one" || who.who === "me";
  switch (outcome?.kind) {
    case "offline":
      return t("newJob.offline");
    case "failed":
      return t("newJob.failed", { message: outcome.message });
    case "no_techs":
      return t("newJob.offers.noTechs");
    case "dispatch_offline":
      return t(isAssign ? "newJob.assign.offline" : "newJob.offers.offline");
    case "dispatch_failed":
      return t(isAssign ? "newJob.assign.failed" : "newJob.offers.failed", {
        message: outcome.message,
      });
    default:
      return Object.keys(errors).length > 0 ? t("newJob.check") : null;
  }
}

export function footerLine(form: NewJobForm): string | null {
  // A made job has no draft any more.
  if (form.jobExists) return outcomeLine(form);
  // Said first: "Your draft is saved" must not cover that it is not.
  if (form.saved === "refused") return t("newJob.draftNotSaved");
  return outcomeLine(form) ?? (form.saved === "saved" ? t("newJob.draftSaved") : null);
}

/** 409 tech_busy: the job is made, so the only choice left is who has it. */
function BusyCheck({ form }: { form: NewJobForm }) {
  const { who } = form;
  return (
    <Dialog
      open
      role="alertdialog"
      title={
        who.who === "me"
          ? t("newJob.busy.titleMe")
          : t("newJob.busy.title", { name: personName(who.tech?.name) })
      }
      description={t("newJob.busy.body")}
      onOpenChange={(open) => {
        if (!open) form.done();
      }}
      footer={
        <>
          <Button size="sm" variant="secondary" disabled={form.sending} onClick={form.done}>
            {t("newJob.busy.later")}
          </Button>
          <Button size="sm" disabled={form.sending} onClick={form.assignAnyway}>
            {t("newJob.busy.anyway")}
          </Button>
        </>
      }
    />
  );
}

/** The job exists: only its next step is left, so the form's buttons are gone. */
function MadeJobButtons({ form }: { form: NewJobForm }) {
  const kind = form.outcome?.kind;
  const done = useRef<HTMLButtonElement>(null);
  // The pressed button went away with its focus.
  useEffect(() => done.current?.focus(), []);
  return (
    <>
      {kind === "tech_busy" ? <BusyCheck form={form} /> : null}
      {kind === "dispatch_offline" ? (
        <Button size="sm" variant="secondary" disabled={form.sending} onClick={form.tryAgain}>
          {t("newJob.retry")}
        </Button>
      ) : null}
      <Button ref={done} size="sm" disabled={form.sending} onClick={form.done}>
        {t("newJob.done")}
      </Button>
    </>
  );
}

export function NewJobFooter({ form }: { form: NewJobForm }) {
  if (form.jobExists) return <MadeJobButtons form={form} />;
  return (
    <>
      <Button size="sm" variant="secondary" disabled={form.sending} onClick={form.close}>
        {t("newJob.cancel")}
      </Button>
      <Button
        size="sm"
        disabled={form.sending || !form.jobTypes.isSuccess || form.who.isMissing}
        onClick={form.submit}
      >
        {form.outcome?.kind === "open_job" ? t("newJob.createAnyway") : form.who.label}
      </Button>
    </>
  );
}
