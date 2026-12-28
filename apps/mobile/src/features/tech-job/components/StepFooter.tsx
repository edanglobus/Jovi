// The one button of a job a person does themselves, with what the last press answered over it (B903).
import { Button, FormNote } from "@jovi/ui";
import { t } from "../../../i18n";
import { stepWords } from "../../job-steps";
import type { NextStep } from "../work";
import type { jobNotes } from "./JobActions";

type Props = {
  notes: ReturnType<typeof jobNotes>;
  step: NextStep | null;
  moving: boolean;
  onStep: (to: NextStep["to"]) => void;
};

export function StepFooter({ notes, step, moving, onStep }: Props) {
  return (
    <>
      {notes.map(({ text, isError }) => (
        <FormNote key={text} align="center" {...(isError ? { tone: "error" } : { announce: true })}>
          {text}
        </FormNote>
      ))}
      {step ? (
        <Button loading={moving} loadingLabel={t("working.saving")} onPress={() => onStep(step.to)}>
          {stepWords(step)}
        </Button>
      ) : null}
    </>
  );
}
