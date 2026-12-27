// What the tech can do on the job page (B378): the quiet buttons at its end, and the fixed bar with
// the one main button. Which of them show is decided in ../work.ts.
import { Button, FormNote } from "@jovi/ui";
import { View } from "react-native";
import { errorMessage, t } from "../../../i18n";
import type { useJobWork } from "../hooks/use-job-work";
import type { jobButtons, NextStep } from "../work";

type Buttons = ReturnType<typeof jobButtons>;

/** Close job before Arrived (B803), Change tech (an owner on their own job, B786), Customer canceled and Give job back. */
export function JobActions({
  closeEarly,
  onClose,
  customerCanceled,
  handBack,
  isOffice,
  onChangeTech,
  onCanceled,
  onHandBack,
}: Pick<Buttons, "closeEarly" | "customerCanceled" | "handBack"> & {
  onClose: () => void;
  /** They may give the job to anyone, so there is nobody to give it back to. */
  isOffice: boolean;
  /** Null: they may not, or a move still waits on the phone. */
  onChangeTech: (() => void) | null;
  onCanceled: () => void;
  onHandBack: () => void;
}) {
  return (
    <View>
      {closeEarly ? (
        <Button variant="tertiary" onPress={onClose}>
          {t("techJob.closeJob")}
        </Button>
      ) : null}
      {onChangeTech ? (
        <Button variant="tertiary" onPress={onChangeTech}>
          {t("whoTakesIt.changeTech")}
        </Button>
      ) : null}
      {customerCanceled ? (
        <Button variant="tertiary" onPress={onCanceled}>
          {t("techJob.customerCanceled")}
        </Button>
      ) : null}
      {handBack && !isOffice ? (
        <Button variant="tertiary" onPress={onHandBack}>
          {t("techJob.handBack.open")}
        </Button>
      ) : null}
    </View>
  );
}

interface JobNote {
  text: string;
  isError: boolean;
}

/** What the last press answered, if it needs words. They show over the main button, in sight. */
export function jobNotes(
  moved: ReturnType<typeof useJobWork>["moved"],
  closeSaved: boolean,
  linkFailed: boolean,
): JobNote[] {
  const notes: JobNote[] = [];
  if (moved?.kind === "reload") notes.push({ text: t("techJob.moved"), isError: false });
  if (moved?.kind === "offline") notes.push({ text: t("techJob.offline"), isError: true });
  if (moved?.kind === "failed") notes.push({ text: errorMessage(moved.error), isError: true });
  if (closeSaved) notes.push({ text: t("techJob.closeSaved"), isError: false });
  if (linkFailed) notes.push({ text: t("techJob.linkFailed"), isError: true });
  return notes;
}

/** What the last press answered, then what the main button does for the customer (B804). */
export const JobNotes = ({ notes, hint }: { notes: JobNote[]; hint: string | null }) => (
  <>
    {notes.map(({ text, isError }) =>
      isError ? (
        <FormNote key={text} tone="error">
          {text}
        </FormNote>
      ) : (
        <FormNote key={text} announce>
          {text}
        </FormNote>
      ),
    )}
    {hint ? <FormNote>{hint}</FormNote> : null}
  </>
);

/** The inside of the page's fixed bar. */
export function JobFooter({
  notes,
  hint,
  step,
  moving,
  onStep,
}: {
  notes: JobNote[];
  hint: string | null;
  step: NextStep | null;
  moving: boolean;
  onStep: (to: NextStep["to"]) => void;
}) {
  return (
    <>
      <JobNotes notes={notes} hint={hint} />
      {step ? (
        <Button
          icon="check"
          loading={moving}
          loadingLabel={t("working.saving")}
          onPress={() => onStep(step.to)}
        >
          {t(step.label)}
        </Button>
      ) : null}
    </>
  );
}
