// The end of New job: what the draft or the last send said, and the buttons for it.
import { Button, Dialog } from "@jovi/ui/web";
import { type ReactNode, useEffect, useRef } from "react";
import { personName, t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";
import type { WhenAsked } from "../hooks/use-when-asked";
import { outcomeLine } from "../outcome";
import { whenInLine } from "../when-choices";

export function footerLine(form: NewJobForm): string | null {
  const said = outcomeLine(form.outcome, form.who.who);
  // A made job has no draft any more.
  if (form.jobExists) return said;
  // Said first: "Your draft is saved" must not cover that it is not.
  if (form.saved === "refused") return t("newJob.draftNotSaved");
  if (said) return said;
  if (Object.keys(form.errors).length > 0) return t("newJob.check");
  return form.saved === "saved" && !form.clears ? t("newJob.draftSaved") : null;
}

/** The job in one line, to read back to the customer: "Rekey, Grace Kim, now" (B1000). */
export function SaidSoFar({ form, when: { now, part } }: { form: NewJobForm; when: WhenAsked }) {
  const when = whenInLine(part, now, form.zone.timeZone);
  const [lead, ...rest] = [form.jobType?.name, form.draft.customerName.trim()].filter(Boolean);
  if (!lead) return when ? t("newJob.line.start", { when }) : t("newJob.line.noTime");
  return (
    <>
      <b style={{ fontWeight: 600, color: "var(--color-ink)" }}>{lead}</b>
      {[...rest, when]
        .filter(Boolean)
        .map((one) => `, ${one}`)
        .join("")}
    </>
  );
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
          <Button
            size="sm"
            loading={form.sending}
            loadingLabel={t("working.sending")}
            onClick={form.assignAnyway}
          >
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

/** What is missing ("Next: which job?"), else what the press does. */
function mainLabel({ missing, outcome, who, draft, addresses, clears }: NewJobForm): string {
  if (missing && clears) return t(`newJob.first.${missing}`);
  if (missing === "phone" && draft.customerName.trim()) return t("newJob.next.phoneOf");
  if (missing === "address" && addresses.length > 1) return t("newJob.next.whichAddress");
  if (missing) return t(`newJob.next.${missing}`);
  return outcome?.kind === "open_job" ? t("newJob.createAnyway") : who.label;
}

/** `first`: in the new look Cancel is at the top, and here is the other way out. */
export function NewJobFooter({ form, first }: { form: NewJobForm; first?: ReactNode }) {
  if (form.jobExists) return <MadeJobButtons form={form} />;
  return (
    <>
      {first === undefined ? (
        <Button size="sm" variant="secondary" disabled={form.sending} onClick={form.close}>
          {t("newJob.cancel")}
        </Button>
      ) : (
        first
      )}
      <Button
        size="sm"
        // Something is missing: the press goes there, so it does not look like the send.
        variant={form.missing ? "soft" : "primary"}
        disabled={!form.jobTypes.isSuccess}
        loading={form.sending}
        loadingLabel={t("working.creating")}
        onClick={form.submit}
      >
        {mainLabel(form)}
      </Button>
    </>
  );
}
