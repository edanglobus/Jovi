// The end of New job: what the draft or the last send said, and the button: the part that is missing, or the send.
import { customerAddresses, type MissingPart } from "@jovi/shared";
import { Button, FormNote, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { assignFailedNote } from "../assign";
import { draftWords } from "../draft-saver";
import type { NewJobForm } from "../hooks/use-new-job";
import { offersNote } from "../offers-state";
import { mainButton } from "../who";
import { assigneeName } from "./BusyDialog";

/** The job is made, but its next step did not go out; null: it is not made, or all is well. */
function madeJobNote({ assign, offers, draft }: NewJobForm) {
  if (offers) return offersNote(offers);
  const name = assigneeName(draft);
  if (!name || !assign || assign.kind === "tech_busy") return null;
  return assign.kind === "offline"
    ? { text: t("newJob.assign.offline", { name }), canRetry: true }
    : { text: assignFailedNote(name, assign.error), canRetry: false };
}

/** "Next: which job?". */
function nextLabel(part: MissingPart, { draft, customer }: NewJobForm): string {
  if (part === "phone" && draft?.customerName.trim()) return t("newJob.next.phoneOf");
  if (part === "address" && customerAddresses(customer).length > 1) {
    return t("newJob.next.whichAddress");
  }
  return t(`newJob.next.${part}`);
}

type Props = {
  form: NewJobForm;
  onNext: (part: MissingPart) => void;
  onFinishLater: () => void;
  onClose: () => void;
};

export function NewJobFooter({ form, onNext, onFinishLater, onClose }: Props) {
  const made = madeJobNote(form);
  if (made) {
    return (
      <>
        <FormNote tone="error">{made.text}</FormNote>
        {/* Only the step that failed is sent again, never a second job. */}
        {made.canRetry ? (
          <Button
            loading={form.sending}
            loadingLabel={t("working.sending")}
            onPress={form.retryAssign}
          >
            {t("newJob.assign.retry")}
          </Button>
        ) : null}
        <Button variant="secondary" onPress={onClose}>
          {t("newJob.assign.done")}
        </Button>
      </>
    );
  }
  const { problem } = draftWords(form.saveFailed);
  const { missing } = form;
  return (
    <>
      {form.banner ? <FormNote tone="error">{form.banner}</FormNote> : null}
      {problem ? <FormNote tone="error">{problem}</FormNote> : null}
      {missing && !form.sending ? (
        <View style={styles.row}>
          {form.isBlank ? null : (
            <Button variant="tertiary" onPress={onFinishLater}>
              {t("newJob.finishLater")}
            </Button>
          )}
          <Button variant="soft" style={styles.next} onPress={() => onNext(missing)}>
            {nextLabel(missing, form)}
          </Button>
        </View>
      ) : (
        <Button
          loading={form.sending}
          loadingLabel={t("working.creating")}
          disabled={!form.who}
          onPress={() => form.submit(form.openJob)}
        >
          {form.openJob || !form.who
            ? t(form.openJob ? "newJob.createAnyway" : "newJob.create")
            : mainButton(form.who).label}
        </Button>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  // Large text puts them under each other.
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  next: { flexGrow: 1 },
});
