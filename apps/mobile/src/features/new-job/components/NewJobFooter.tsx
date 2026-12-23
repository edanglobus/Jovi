// The end of New job: what the draft or the last send said, and the button for it.
import { Button, FormNote } from "@jovi/ui";
import { errorMessage, t } from "../../../i18n";
import { assignFailedNote } from "../assign";
import { draftWords } from "../draft-saver";
import type { NewJobForm } from "../hooks/use-new-job";
import { mainButton } from "../who";
import { assigneeName } from "./BusyDialog";

/** The job is made, but its next step did not go out; null: it is not made, or all is well. */
function madeJobNote({ assign, offers, draft }: NewJobForm) {
  if (offers) {
    const text =
      offers.kind === "no_techs"
        ? t("newJob.offers.noTechs")
        : offers.kind === "offline"
          ? t("newJob.offers.offline")
          : t("newJob.offers.failed", { message: errorMessage(offers.error) });
    return { text, canRetry: offers.kind === "offline" };
  }
  const name = assigneeName(draft);
  if (!name || !assign || assign.kind === "tech_busy") return null;
  return assign.kind === "offline"
    ? { text: t("newJob.assign.offline", { name }), canRetry: true }
    : { text: assignFailedNote(name, assign.error), canRetry: false };
}

export function NewJobFooter({ form, onClose }: { form: NewJobForm; onClose: () => void }) {
  const made = madeJobNote(form);
  if (made) {
    return (
      <>
        <FormNote tone="error">{made.text}</FormNote>
        {/* Only the step that failed is sent again, never a second job. */}
        {made.canRetry ? (
          <Button loading={form.sending} onPress={form.retryAssign}>
            {t("newJob.assign.retry")}
          </Button>
        ) : null}
        <Button variant="secondary" onPress={onClose}>
          {t("newJob.assign.done")}
        </Button>
      </>
    );
  }
  const main = form.who ? mainButton(form.who) : { label: t("newJob.create"), disabled: true };
  const { problem } = draftWords(form.saveFailed);
  return (
    <>
      {form.banner ? <FormNote tone="error">{form.banner}</FormNote> : null}
      {problem ? <FormNote tone="error">{problem}</FormNote> : null}
      <Button
        loading={form.sending}
        // Job types first: without them the job type can't be checked or marked.
        disabled={main.disabled || !form.jobTypes.isSuccess}
        onPress={() => form.submit(form.openJob)}
      >
        {form.openJob ? t("newJob.createAnyway") : main.label}
      </Button>
    </>
  );
}
