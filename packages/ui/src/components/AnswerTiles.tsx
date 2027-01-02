// Phone AnswerTiles (design/v4/servlex-look 9-tech, "Closing a job"): the answers to one question, big
// and two in a row, or three when there are many. A press is the answer. On
// a form the answer stays `picked`.
import { DOUBLE_PRESS_MS } from "@jovi/shared";
import { ActivityIndicator, Text, View } from "react-native";
import { useColors } from "../look";
import { useRoomy } from "../use-roomy";
import { DimmingPressable } from "./PressArea";

export type AnswerTile<Id extends string> = {
  id: Id;
  label: string;
  /** Small, under the label: who is free at that hour. */
  line?: string | undefined;
  /** The line says something is in the way. It can still be picked. */
  isWarning?: boolean;
};
export type AnswerTilesProps<Id extends string> = {
  /** The question, for a screen reader. */
  label: string;
  answers: readonly AnswerTile<Id>[];
  onAnswer: (id: Id) => void;
  disabled?: boolean;
  /** The answer that is on its way. */
  working?: Id | null;
  /** Always three in a row, each as wide as the others: one of several groups under each other. */
  inThrees?: boolean;
  /** On a form: the answer so far, null for none. */
  picked?: Id | null;
};

/**
 * The last answer given by a press. Shared by all questions on purpose: the next one is another AnswerTiles that
 * stands in the same place, and no one reads a new question in that time.
 */
const last = { question: "", at: 0 };

/** False for the second press of a fast double press that lands on the next question. */
function isMeant(question: string): boolean {
  const now = Date.now();
  if (last.question !== question && now - last.at < DOUBLE_PRESS_MS) return false;
  last.question = question;
  last.at = now;
  return true;
}

const tileWords = (isPicked: boolean, isOff: boolean) => {
  if (isPicked) return "text-text-on-action";
  return isOff ? "text-text-tertiary" : "text-text-primary";
};

const lineWords = (isPicked: boolean, isWarning: boolean) => {
  if (isPicked) return "text-text-on-action";
  return isWarning ? "text-status-danger" : "text-text-secondary";
};

function TileWords({
  words,
  line,
  isPicked,
  isOff,
  isWarning,
}: {
  words: string;
  line: string | undefined;
  isPicked: boolean;
  isOff: boolean;
  isWarning: boolean;
}) {
  const roomy = useRoomy();
  return (
    <View className="shrink items-center">
      <Text className={`text-center font-sans text-body font-[600] ${tileWords(isPicked, isOff)}`}>
        {words}
      </Text>
      {line ? (
        <Text
          numberOfLines={roomy ? 1 : undefined}
          className={`text-center font-sans text-caption ${lineWords(isPicked, isWarning)}`}
        >
          {line}
        </Text>
      ) : null}
    </View>
  );
}

export function AnswerTiles<Id extends string>({
  label,
  answers,
  onAnswer,
  disabled = false,
  working = null,
  inThrees = false,
  picked,
}: AnswerTilesProps<Id>) {
  const { text } = useColors();
  const roomy = useRoomy();
  const row = inThrees || answers.length > 4 ? "basis-[30%]" : "basis-[45%]";
  // Empty places end a row that isn't full.
  const empty = inThrees && roomy ? (3 - (answers.length % 3)) % 3 : 0;
  return (
    <View
      role={picked === undefined ? "group" : "radiogroup"}
      aria-label={label}
      className="flex-row flex-wrap gap-2.5"
    >
      {answers.map(({ id, label: words, line, isWarning = false }) => {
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
            onPress={() => {
              if (picked !== undefined || isMeant(label)) onAnswer(id);
            }}
            className={`${line === undefined ? "min-h-14" : "min-h-12"} grow flex-row items-center justify-center gap-2 rounded-[16px] px-2 ${line === undefined ? "py-3" : "py-1.5"} ${isPicked ? "bg-action-primary" : "bg-bg-card"} ${roomy ? row : "basis-full"}`}
          >
            {working === id ? <ActivityIndicator color={text.secondary} /> : null}
            <TileWords {...{ words, line, isPicked, isOff, isWarning }} />
          </DimmingPressable>
        );
      })}
      {["a", "b"].slice(0, empty).map((place) => (
        <View key={place} aria-hidden className={`grow px-2 ${row}`} />
      ))}
    </View>
  );
}
