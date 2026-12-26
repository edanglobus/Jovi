// "What to ask" in a job type's panel (B751): its questions as rows, one opens at a time.
// The rules are shared: `job-type-questions.ts` of `@jovi/shared`.
import {
  answerKinds,
  canAddQuestion,
  type QuestionLines,
  type TypedQuestion,
  withNewQuestion,
  withoutQuestion,
  withQuestion,
} from "@jovi/shared";
import { Button, Checkbox, ChoiceChips, Icon, Input, TextLink } from "@jovi/ui/web";
import { useId, useState } from "react";
import { t } from "../../../i18n";
import { lineText } from "../../ui";

/** "Text · Required" */
const answerLine = ({ type, options, required }: TypedQuestion): string =>
  t("settings.jobTypes.questionLine", {
    answer: t(`settings.jobTypes.answer.${type}`, { options: (options ?? []).join(", ") }),
    need: t(required ? "settings.jobTypes.required" : "settings.jobTypes.optional"),
  });

export function JobTypeQuestions({
  questions,
  lines,
  busy,
  onChange,
}: {
  questions: readonly TypedQuestion[];
  lines: QuestionLines;
  busy: boolean;
  onChange: (questions: TypedQuestion[]) => void;
}) {
  const addId = useId();
  const [openId, setOpenId] = useState<string | null>(null);
  const canAdd = canAddQuestion(questions);
  const add = () => {
    const id = crypto.randomUUID();
    onChange(withNewQuestion(questions, id));
    setOpenId(id);
  };
  const remove = (id: string) => {
    onChange(withoutQuestion(questions, id));
    // The pressed link is gone, and Add question may be off until the list is drawn again.
    requestAnimationFrame(() => document.getElementById(addId)?.focus());
  };
  return (
    <fieldset className="job-type-part">
      <legend>{t("settings.jobTypes.questions")}</legend>
      {questions.length > 0 ? (
        <ul className="job-type-questions">
          {questions.map((question) => {
            const { id, label } = question;
            // A question with a problem can't be closed over it.
            const isOpen = id === openId || lines[id] !== undefined;
            return (
              <li key={id}>
                <button
                  type="button"
                  className="job-type-question"
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(id === openId ? null : id)}
                >
                  <span>
                    <strong>{label.trim() || t("settings.jobTypes.newQuestion")}</strong>
                    <span>{answerLine(question)}</span>
                  </span>
                  <Icon name="chevron-forward" />
                </button>
                {isOpen ? (
                  <OpenQuestion
                    question={question}
                    line={lines[id]}
                    busy={busy}
                    onChange={(change) => {
                      // Open by its problem only: it stays open once that is fixed.
                      setOpenId(id);
                      onChange(withQuestion(questions, id, change));
                    }}
                    onRemove={() => remove(id)}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      <Button
        id={addId}
        variant="secondary"
        className="job-type-add-question"
        disabled={busy || !canAdd}
        onClick={add}
      >
        {t("settings.jobTypes.addQuestion")}
      </Button>
      <p className="job-type-line">
        {t(canAdd ? "settings.jobTypes.questionsHint" : "settings.jobTypes.questionsMost")}
      </p>
    </fieldset>
  );
}

function OpenQuestion({
  question: { key, label, type, required },
  line,
  busy,
  onChange,
  onRemove,
}: {
  question: TypedQuestion;
  line: QuestionLines[string] | undefined;
  busy: boolean;
  onChange: (change: Parameters<typeof withQuestion>[2]) => void;
  onRemove: () => void;
}) {
  return (
    <div className="job-type-question-open">
      <Input
        size="lg"
        label={t("settings.jobTypes.question")}
        autoComplete="off"
        // biome-ignore lint/a11y/noAutofocus: the person just pressed Add question
        autoFocus={key === undefined && label === ""}
        value={label}
        readOnly={busy}
        onChange={({ target }) => onChange({ label: target.value })}
        error={line && lineText(line)}
      />
      {type === "select" ? null : (
        <ChoiceChips
          label={t("settings.jobTypes.answer")}
          choices={answerKinds.map((value) => ({
            value,
            label: t(`settings.jobTypes.answer.${value}`),
          }))}
          picked={type}
          disabled={busy}
          onPick={(kind) => kind && onChange({ type: kind })}
        />
      )}
      <Checkbox
        label={t("settings.jobTypes.required")}
        checked={required}
        disabled={busy}
        onCheckedChange={(isRequired) => onChange({ required: isRequired })}
      />
      <TextLink className="job-type-remove-question" disabled={busy} onClick={onRemove}>
        {t("settings.jobTypes.removeQuestion")}
      </TextLink>
    </div>
  );
}
