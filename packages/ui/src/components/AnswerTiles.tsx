// Phone AnswerTiles (design/v4/servlex-look 9-tech, "Closing a job"): the answers to one question, big
// and two in a row. A press is the answer; nothing stays picked.
import { ActivityIndicator, Text, View } from "react-native";
import { useColors } from "../look";
import { useRoomy } from "../use-roomy";
import { DimmingPressable } from "./PressArea";

export type AnswerTile<Id extends string> = { id: Id; label: string };
export type AnswerTilesProps<Id extends string> = {
  /** The question, for a screen reader. */
  label: string;
  answers: readonly AnswerTile<Id>[];
  onAnswer: (id: Id) => void;
  disabled?: boolean;
  /** The answer that is on its way. */
  working?: Id | null;
};

export function AnswerTiles<Id extends string>({
  label,
  answers,
  onAnswer,
  disabled = false,
  working = null,
}: AnswerTilesProps<Id>) {
  const { text } = useColors();
  const roomy = useRoomy();
  return (
    <View role="group" aria-label={label} className="flex-row flex-wrap gap-2.5">
      {answers.map((answer) => (
        <DimmingPressable
          key={answer.id}
          role="button"
          aria-busy={working === answer.id}
          aria-disabled={disabled}
          disabled={disabled}
          onPress={() => onAnswer(answer.id)}
          className={`min-h-14 grow flex-row items-center justify-center gap-2 rounded-[16px] bg-bg-card px-3 py-3 ${roomy ? "basis-[45%]" : "basis-full"}`}
        >
          {working === answer.id ? <ActivityIndicator color={text.secondary} /> : null}
          <Text
            className={`font-sans text-body font-[600] ${disabled && working !== answer.id ? "text-text-tertiary" : "text-text-primary"}`}
          >
            {answer.label}
          </Text>
        </DimmingPressable>
      ))}
    </View>
  );
}
