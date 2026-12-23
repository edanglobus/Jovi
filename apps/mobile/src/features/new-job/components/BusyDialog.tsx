// 409 tech_busy after the assign (F11): the job is made, so the only choice left is who has it.
import { Dialog } from "@jovi/ui";
import { t } from "../../../i18n";
import { overlapDialog } from "../assign";
import { draftLength } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";

/** Who the assign named, for its messages: "you" for Me. */
export const assigneeName = (draft: NewJobForm["draft"]) =>
  draft?.who === "self" ? t("newJob.self.name") : draft?.assignTo?.name;

export function BusyDialog({ form }: { form: NewJobForm }) {
  const { draft, assign } = form;
  const name = assigneeName(draft);
  // No time picked: no calendar was read, so the dialog takes its short form.
  const words =
    assign?.kind === "tech_busy" && draft && name
      ? overlapDialog({
          techName: name,
          self: draft.who === "self",
          busyJobIds: assign.busyJobIds,
          calendar: assign.calendar,
          scheduledAt: draft.scheduledAt ?? "",
          durationMinutes: form.jobType ? draftLength(draft, form.jobType) : 0,
        })
      : null;
  return (
    <Dialog
      visible={words !== null}
      title={words?.title ?? ""}
      body={words?.body ?? ""}
      main={{ label: words?.pickAnother ?? "", onPress: form.pickAnotherTech }}
      second={{ label: words?.anyway ?? "", loading: form.sending, onPress: form.assignAnyway }}
      onClose={form.pickAnotherTech}
    />
  );
}
