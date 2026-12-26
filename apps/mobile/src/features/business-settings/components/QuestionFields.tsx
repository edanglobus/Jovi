// "What to ask" in a job type's sheet (B751): its questions as rows, one opens at a time.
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
import {
  Button,
  Checkbox,
  ChoiceChips,
  GroupCard,
  Input,
  ListRow,
  space,
  TextLink,
} from "@jovi/ui";
import { randomUUID } from "expo-crypto";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { codeText, questionLine } from "../job-types";

export function QuestionFields({
  questions,
  lines,
  disabled,
  onChange,
}: {
  questions: readonly TypedQuestion[];
  lines: QuestionLines;
  disabled: boolean;
  onChange: (questions: TypedQuestion[]) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const canAdd = canAddQuestion(questions);
  const add = () => {
    const id = randomUUID();
    onChange(withNewQuestion(questions, id));
    setOpenId(id);
  };
  return (
    <GroupCard
      title={t("businessSettings.jobType.questions")}
      note={t(
        canAdd
          ? "businessSettings.jobType.questionsHint"
          : "businessSettings.jobType.questionsMost",
      )}
      action={
        <Button variant="tertiary" size="sm" disabled={disabled || !canAdd} onPress={add}>
          {t("businessSettings.jobType.addQuestion")}
        </Button>
      }
    >
      {questions.map((question) => {
        const { id, label } = question;
        // A question with a problem can't be closed over it.
        const isOpen = id === openId || lines[id] !== undefined;
        return (
          <View key={id}>
            <ListRow
              title={label.trim() || t("businessSettings.jobType.newQuestion")}
              line={questionLine(question)}
              disabled={disabled}
              onPress={() => setOpenId(id === openId ? null : id)}
            />
            {isOpen ? (
              <OpenQuestion
                question={question}
                line={lines[id]}
                disabled={disabled}
                onChange={(change) => {
                  // Open by its problem only: it stays open once that is fixed.
                  setOpenId(id);
                  onChange(withQuestion(questions, id, change));
                }}
                onRemove={() => onChange(withoutQuestion(questions, id))}
              />
            ) : null}
          </View>
        );
      })}
    </GroupCard>
  );
}

function OpenQuestion({
  question: { key, label, type, required },
  line,
  disabled,
  onChange,
  onRemove,
}: {
  question: TypedQuestion;
  line: QuestionLines[string] | undefined;
  disabled: boolean;
  onChange: (change: Parameters<typeof withQuestion>[2]) => void;
  onRemove: () => void;
}) {
  return (
    <View style={styles.open}>
      <Input
        label={t("businessSettings.jobType.question")}
        value={label}
        disabled={disabled}
        autoFocus={key === undefined && label === ""}
        onChangeText={(words) => onChange({ label: words })}
        {...(line && { error: codeText(line) })}
      />
      {type === "select" ? null : (
        <ChoiceChips
          label={t("businessSettings.jobType.answer")}
          choices={answerKinds.map((value) => ({
            value,
            label: t(`businessSettings.jobType.answer.${value}`),
          }))}
          picked={type}
          disabled={disabled}
          onPick={(kind) => kind && onChange({ type: kind })}
        />
      )}
      <Checkbox
        label={t("businessSettings.jobType.required")}
        checked={required}
        disabled={disabled}
        onCheckedChange={(isRequired) => onChange({ required: isRequired })}
      />
      <TextLink tone="danger" disabled={disabled} onPress={onRemove}>
        {t("businessSettings.jobType.removeQuestion")}
      </TextLink>
    </View>
  );
}

const styles = StyleSheet.create({
  open: { gap: space.md, paddingHorizontal: space.lg, paddingBottom: space.lg },
});
