// The end of New job: what the draft or the last send said, and the button: the part that is missing, or the send.
import { customerAddresses, type MissingPart } from "@jovi/shared";
import { Button, FormNote, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { assignFailedNote } from "../assign";
import { draftWords } from "../draft-saver";
import type { NewJobDraft } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { offersNote } from "../offers-state";
import { whenInLine } from "../when-choices";
import { mainButton, sendingLabel } from "../who";
import { assigneeName } from "./BusyDialog";
import { isPickingAddress } from "./NewCustomer";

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

/** In the new look: what is still to do, and an address that is being picked is not there yet. */
const firstOf = (form: NewJobForm): MissingPart | null => {
  if (form.sending) return null;
  return form.missing !== "phone" && isPickingAddress(form) ? "address" : form.missing;
};

type Props = {
  form: NewJobForm;
  /** Finish later is in the question after Cancel, so one button stands here. */
  isNewLook?: boolean;
  onNext: (part: MissingPart) => void;
  onFinishLater: () => void;
  onClose: () => void;
};

export function NewJobFooter({ form, isNewLook = false, onNext, onFinishLater, onClose }: Props) {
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
  return <NextOrSend {...{ form, isNewLook, onNext, onFinishLater }} />;
}

function NextOrSend({
  form,
  isNewLook,
  onNext,
  onFinishLater,
}: Omit<Props, "onClose" | "isNewLook"> & { isNewLook: boolean }) {
  const { problem } = draftWords(form.saveFailed);
  const { missing } = form;
  const toDo = isNewLook ? firstOf(form) : null;
  return (
    <>
      {form.banner ? <FormNote tone="error">{form.banner}</FormNote> : null}
      {problem ? <FormNote tone="error">{problem}</FormNote> : null}
      {isNewLook && form.draft ? <SaidSoFar form={form} draft={form.draft} /> : null}
      {toDo ? (
        <Button variant="soft" onPress={() => onNext(toDo)}>
          {t(`newJob.first.${toDo}`)}
        </Button>
      ) : null}
      {missing && !toDo && !form.sending ? (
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
      ) : null}
      {form.sending || !(missing || toDo) ? <Send {...{ form, isNewLook }} /> : null}
    </>
  );
}

/** The job in one line, to read back to the customer: "Lockout, Tom Becker, now". */
function SaidSoFar({ form, draft }: { form: NewJobForm; draft: NewJobDraft }) {
  const when = whenInLine(draft, new Date(), form.zone.timeZone);
  const [lead, ...rest] = [form.jobType?.name, draft.customerName.trim()].filter(Boolean);
  // Always a line, so the page keeps its height.
  if (!lead) {
    const start = when ? t("newJob.line.start", { when }) : t("newJob.line.noTime");
    return <FormNote align="center">{start}</FormNote>;
  }
  return (
    <FormNote align="center" lead={lead}>
      {[...rest, when]
        .filter(Boolean)
        .map((one) => `, ${one}`)
        .join("")}
    </FormNote>
  );
}

function Send({ form, isNewLook }: { form: NewJobForm; isNewLook: boolean }) {
  return (
    <Button
      loading={form.sending}
      loadingLabel={isNewLook && form.who ? sendingLabel(form.who) : t("working.creating")}
      disabled={!form.who}
      onPress={() => form.submit(form.openJob)}
    >
      {form.openJob || !form.who
        ? t(form.openJob ? "newJob.createAnyway" : "newJob.create")
        : mainButton(form.who).label}
    </Button>
  );
}

const styles = StyleSheet.create({
  // Large text puts them under each other.
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  next: { flexGrow: 1 },
});
