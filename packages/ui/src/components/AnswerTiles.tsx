// Phone AnswerTiles (design/v4/servlex-look 9-tech, "Closing a job"): the answers to one question, big
// and two in a row, or three when there are many. A press is the answer. On
// a form the answer stays `picked`.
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
  /** On a form: the answer so far, null for none. */
  picked?: Id | null;
};

const tileWords = (isPicked: boolean, isOff: boolean) => {
  if (isPicked) return "text-text-on-action";
  return isOff ? "text-text-tertiary" : "text-text-primary";
};

export function AnswerTiles<Id extends string>({
  label,
  answers,
  onAnswer,
  disabled = false,
  working = null,
  picked,
}: AnswerTilesProps<Id>) {
  const { text } = useColors();
  const roomy = useRoomy();
  const row = answers.length > 4 ? "basis-[30%]" : "basis-[45%]";
  return (
    <View
      role={picked === undefined ? "group" : "radiogroup"}
      aria-label={label}
      className="flex-row flex-wrap gap-2.5"
    >
      {answers.map(({ id, label: words }) => {
        const isPicked = picked === id;
        const isOff = disabled && working !== id;
        return (
          <DimmingPressable
            key={id}
            role={picked === undefined ? "button" : "radio"}
            {...(picked !== undefined && { "aria-checked": isPicked })}
            aria-busy={working === id}
            aria-disabled={disabled}
            disabled={disabled}
            onPress={() => onAnswer(id)}
            className={`min-h-14 grow flex-row items-center justify-center gap-2 rounded-[16px] px-2 py-3 ${isPicked ? "bg-action-primary" : "bg-bg-card"} ${roomy ? row : "basis-full"}`}
          >
            {working === id ? <ActivityIndicator color={text.secondary} /> : null}
            <Text
              className={`text-center font-sans text-body font-[600] ${tileWords(isPicked, isOff)}`}
            >
              {words}
            </Text>
          </DimmingPressable>
        );
      })}
    </View>
  );
}
