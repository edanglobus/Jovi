// The end of New job: what the draft or the last send said, and the button: the part that is missing, or the send.
import { customerAddresses, type MissingPart } from "@jovi/shared";
import { Button, FormNote, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { assignFailedNote } from "../assign";
import { draftWords } from "../draft-saver";
import type { NewJobForm } from "../hooks/use-new-job";
import { offersNote } from "../offers-state";
import { nextWords } from "../page";
import { hasWhoToAsk, mainButton } from "../who";
import { assigneeName } from "./BusyDialog";
import { isPickingAddress } from "./NewCustomer";

/** The job is made, but its next step did not go out; null: it is not made, or all is well. */
export function madeJobNote({ assign, offers, draft }: NewJobForm) {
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
  if (form.missing !== "phone" && isPickingAddress(form)) return "address";
  // Who goes is the next page.
  return form.missing === "who" ? null : form.missing;
};

type Props = {
  form: NewJobForm;
  onNext: (part: MissingPart) => void;
  onFinishLater: () => void;
  onClose: () => void;
};

export function NewJobFooter({ form, onNext, onFinishLater, onClose }: Props) {
  const made = madeJobNote(form);
  if (made) return <MadeJob {...{ form, made, onClose }} />;
  return <NextOrSend {...{ form, onNext, onFinishLater }} />;
}

/** The job is made and its next step did not go out. */
export function MadeJob({
  form,
  made,
  onClose,
}: Pick<Props, "form" | "onClose"> & { made: NonNullable<ReturnType<typeof madeJobNote>> }) {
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

/** New job's one button in the new look (B1033): what is still to be said, then who goes. */
export function NewJobPageFooter({
  form,
  onNext,
  onWho,
  onClose,
}: Omit<Props, "onFinishLater"> & { onWho: () => void }) {
  const made = madeJobNote(form);
  const { problem } = draftWords(form.saveFailed);
  const { draft, who, sending } = form;
  const toDo = firstOf(form);
  const isChoice = who !== null && hasWhoToAsk(who);
  if (made) return <MadeJob {...{ form, made, onClose }} />;
  return (
    <>
      {form.banner ? <FormNote tone="error">{form.banner}</FormNote> : null}
      {problem ? <FormNote tone="error">{problem}</FormNote> : null}
      {toDo && draft ? (
        <Button variant="soft" onPress={() => onNext(toDo)}>
          {nextWords(toDo, draft)}
        </Button>
      ) : isChoice ? (
        <Button loading={sending} loadingLabel={t("working.sending")} onPress={onWho}>
          {t("newJob.page.choose")}
        </Button>
      ) : (
        <Send form={form} />
      )}
    </>
  );
}

function NextOrSend({
  form,
  onNext,
  onFinishLater,
}: Pick<Props, "form" | "onNext" | "onFinishLater">) {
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
      ) : null}
      {form.sending || !missing ? <Send form={form} /> : null}
    </>
  );
}

function Send({ form }: { form: NewJobForm }) {
  return (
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
  );
}

const styles = StyleSheet.create({
  // Large text puts them under each other.
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  next: { flexGrow: 1 },
});
