// Phone JobRow (design/v4/servlex-look): one row of a StepGroup. Who or where, a line under it, then the
// time or money over a word, or one small button.

import type { StepColor } from "@jovi/shared";
import { Text, useWindowDimensions, View, type ViewProps } from "react-native";
import { useColors } from "../look";
import { DimmingPressable } from "./PressArea";
import { type SwipeAction, type SwipeForward, SwipeRow } from "./SwipeRow";

export type JobRowProps = {
  title: string;
  /** A small sign after the title: "You" on a job of the person who reads. */
  mark?: string | undefined;
  line?: string | undefined;
  /** The line in the color of its step: what is late or not paid is red. */
  lineColor?: StepColor | undefined;
  /** At the end: "1:00 PM" or "$240", and under it who has it or the step's word. */
  end?: { top?: string; under?: string; underColor?: StepColor | undefined } | undefined;
  /** In place of `end`. `spoken` says what it is for: "Assign Nina Patel". `busy`: "Saving", while it can't be pressed. */
  action?:
    | { label: string; spoken: string; onPress: () => void; busy?: string; disabled?: boolean }
    | undefined;
  onPress?: (() => void) | undefined;
  /** Buttons behind the row, up to three: a swipe shows them, and a screen reader has them as actions. */
  swipe?: readonly SwipeAction[];
  /** The one next step, on a swipe the other way. All the way does it. */
  forward?: SwipeForward | undefined;
  /** Opens and closes once by itself, to show that it can be swiped. */
  isPeeking?: boolean | undefined;
  onSwiped?: (() => void) | undefined;
};

/** The least room for the words beside the end, at normal text. */
const WORDS = 150;

function End({ top, under, underColor }: NonNullable<JobRowProps["end"]>) {
  const { step, text } = useColors();
  return (
    <View className="ms-auto shrink-0 items-end">
      {top ? (
        <Text className="font-sans text-body tabular-nums text-text-primary">{top}</Text>
      ) : null}
      {under ? (
        <Text
          className="font-sans text-body-small"
          style={{ color: underColor ? step[`${underColor}Text`] : text.tertiary }}
        >
          {under}
        </Text>
      ) : null}
    </View>
  );
}

type SpokenActions = Pick<ViewProps, "accessibilityActions" | "onAccessibilityAction">;

/** VoiceOver finds actions only on what it stops at, so they go on the row's own button. */
const spokenActions = (swipe: readonly SwipeAction[]): SpokenActions =>
  swipe.length === 0
    ? {}
    : {
        accessibilityActions: swipe.map(({ id, label }) => ({ name: id, label })),
        onAccessibilityAction: ({ nativeEvent }) =>
          swipe.find(({ id }) => id === nativeEvent.actionName)?.onPress(),
      };

export function JobRow({ swipe = [], forward, isPeeking, onSwiped, ...row }: JobRowProps) {
  // The row's own button does the same step already.
  const spoken = forward && !row.action ? [forward, ...swipe] : swipe;
  return (
    <SwipeRow actions={swipe} {...{ forward, isPeeking, onSwiped }}>
      <Row {...row} spoken={spokenActions(spoken)} />
    </SwipeRow>
  );
}

function Words({
  title,
  mark,
  line,
  lineColor,
}: Pick<JobRowProps, "title" | "mark" | "line" | "lineColor">) {
  const { fontScale } = useWindowDimensions();
  const { step } = useColors();
  // With large text nothing is cut: the name goes on under itself.
  const lines = fontScale > 1 ? undefined : 1;
  return (
    <>
      <View className="flex-row items-center gap-2">
        <Text
          numberOfLines={lines}
          className="shrink font-sans text-body font-[600] text-text-primary"
        >
          {title}
        </Text>
        {mark ? (
          <View className="shrink-0 rounded-full bg-bg-brand-selected px-2 py-0.5">
            <Text className="font-sans text-caption font-[600] text-text-link">{mark}</Text>
          </View>
        ) : null}
      </View>
      {line ? (
        <Text
          numberOfLines={lineColor ? undefined : lines}
          className="font-sans text-body-small text-text-tertiary"
          style={lineColor ? { color: step[`${lineColor}Text`] } : undefined}
        >
          {line}
        </Text>
      ) : null}
    </>
  );
}

function Row({
  title,
  mark,
  line,
  lineColor,
  end,
  action,
  onPress,
  spoken,
}: Omit<JobRowProps, "swipe" | "forward" | "isPeeking" | "onSwiped"> & { spoken: SpokenActions }) {
  const { fontScale } = useWindowDimensions();
  // Beside a button they stand in a column of their own, where a basis would be their height.
  const words = (
    <View
      className="min-w-0 shrink grow"
      style={action ? undefined : { flexBasis: WORDS * fontScale }}
    >
      <Words {...{ title, mark, line, lineColor }} />
    </View>
  );
  const inside = "min-h-15 flex-row flex-wrap items-center gap-x-3 px-4 py-2.5";
  if (action) {
    // A button inside a button can't be reached by VoiceOver, so they stand side by side.
    return (
      <View className={inside}>
        {onPress ? (
          <DimmingPressable
            {...spoken}
            role="button"
            aria-label={[title, mark, line].filter(Boolean).join(", ")}
            onPress={onPress}
            className="min-w-0 shrink grow"
            style={{ flexBasis: WORDS * fontScale }}
          >
            {words}
          </DimmingPressable>
        ) : (
          <View
            {...spoken}
            accessible
            className="min-w-0 shrink grow"
            style={{ flexBasis: WORDS * fontScale }}
          >
            {words}
          </View>
        )}
        <DimmingPressable
          role="button"
          aria-label={action.busy ?? action.spoken}
          aria-busy={action.busy !== undefined}
          disabled={action.disabled || action.busy !== undefined}
          onPress={action.onPress}
          className={`ms-auto min-h-11 justify-center ${action.disabled ? "opacity-50" : "opacity-100"}`}
        >
          <View className="min-h-9 items-center justify-center rounded-full bg-bg-brand-selected px-4 py-2">
            <Text className="font-sans text-label font-[600] text-text-link">
              {action.busy ?? action.label}
            </Text>
          </View>
        </DimmingPressable>
      </View>
    );
  }
  const row = (
    <>
      {words}
      {end ? <End {...end} /> : null}
    </>
  );
  if (!onPress) {
    return (
      <View {...spoken} accessible className={inside}>
        {row}
      </View>
    );
  }
  return (
    <DimmingPressable
      {...spoken}
      role="button"
      aria-label={[title, mark, line, end?.top, end?.under].filter(Boolean).join(", ")}
      onPress={onPress}
      className={inside}
    >
      {row}
    </DimmingPressable>
  );
}
