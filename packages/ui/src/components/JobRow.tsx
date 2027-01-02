// Phone JobRow (design/v4/servlex-look): one row of a StepGroup. Who or where, a line under it, then the
// time or money over a word, or one small button.

import { foundPart, type StepColor } from "@jovi/shared";
import { Text, useWindowDimensions, View, type ViewProps } from "react-native";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import { Avatar } from "./Avatar";
import { FoundText } from "./FoundText";
import { Icon } from "./Icon";
import { LiveDot } from "./LiveDot";
import { DimmingPressable } from "./PressArea";
import { type SwipeAction, type SwipeForward, SwipeRow } from "./SwipeRow";

export type JobRowProps = {
  title: string;
  /** A row about a person: their whole name, for the picture before the words. */
  avatar?: string | undefined;
  /** A small sign after the title: "You" on a job of the person who reads. */
  mark?: string | undefined;
  /** It is under way right now: a green dot after the title, read as these words ("Live now"). */
  live?: string | undefined;
  line?: string | undefined;
  /** The line in the color of its step: what is late or not paid is red. */
  lineColor?: StepColor | undefined;
  /** What was typed to find it: that part is blue in the title, else in the line. */
  typed?: string | undefined;
  /** What was written down about it, under the line: two lines at most. */
  note?: string | undefined;
  /** At the end: "1:00 PM" or "$240", and under it who has it or the step's word. */
  end?:
    | {
        top?: string;
        topColor?: StepColor | undefined;
        under?: string;
        underColor?: StepColor | undefined;
        /** In place of words: a clock on what waits. Silent, so the words say it too. */
        icon?: IconName;
      }
    | undefined;
  /** With `end`: an arrow after it, for a row that leads to a list of its own. */
  hasArrow?: boolean;
  /** Money at the end, before the `action` if there is one: "$834.75". */
  amount?: string | undefined;
  /** In place of `end`. `spoken` says what it is for: "Assign Nina Patel". `busy`: "Saving", while it can't be pressed. */
  action?:
    | { label: string; spoken: string; onPress: () => void; busy?: string; disabled?: boolean }
    | undefined;
  onPress?: (() => void) | undefined;
  /** Blue for a moment: the job just sent, where it stands now. */
  isLit?: boolean | undefined;
  /** One of several to choose: a square before the words, and the whole row is its box. No `action` or `swipe` then. */
  checked?: boolean | undefined;
  /** Buttons behind the row, up to two: a swipe shows them, and a screen reader has them as actions. */
  swipe?: readonly SwipeAction[];
  /** The one next step, on a swipe the other way. All the way does it. */
  forward?: SwipeForward | undefined;
  /** Opens and closes once by itself, to show that it can be swiped. */
  isPeeking?: boolean | undefined;
  onSwiped?: (() => void) | undefined;
};

/** The least room for the words beside the end, at normal text. */
const WORDS = 150;
/** With money and a button after them on one line, as the phone is not wider. */
const WORDS_BY_MONEY = 100;

const basisOf = (amount: string | undefined, fontScale: number) => ({
  flexBasis: (amount ? WORDS_BY_MONEY : WORDS) * fontScale,
});

function End({ top, topColor, under, underColor, icon }: NonNullable<JobRowProps["end"]>) {
  const { fg, step, text } = useColors();
  return (
    <View className="ms-auto shrink-0 items-end">
      {icon ? (
        <View aria-hidden>
          <Icon name={icon} size={18} color={fg.icon} />
        </View>
      ) : null}
      {top ? (
        <Text
          className="font-sans text-body tabular-nums"
          style={{ color: topColor ? step[`${topColor}Text`] : text.primary }}
        >
          {top}
        </Text>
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

function Amount({ children, isHidden }: { children: string; isHidden?: boolean }) {
  return (
    <Text
      aria-hidden={isHidden}
      className="ms-auto shrink-0 font-sans text-body font-[600] tabular-nums text-text-primary"
    >
      {children}
    </Text>
  );
}

/** `isAlone`: no money stands before it. */
function ActionButton({
  action,
  isAlone,
}: {
  action: NonNullable<JobRowProps["action"]>;
  isAlone: boolean;
}) {
  return (
    <DimmingPressable
      role="button"
      aria-label={action.busy ?? action.spoken}
      aria-busy={action.busy !== undefined}
      disabled={action.disabled || action.busy !== undefined}
      onPress={action.onPress}
      className={`${isAlone ? "ms-auto" : ""} min-h-11 justify-center ${action.disabled ? "opacity-50" : "opacity-100"}`}
    >
      <View className="min-h-9 items-center justify-center rounded-full bg-bg-brand-selected px-4 py-2">
        <Text className="font-sans text-label font-[600] text-text-link">
          {action.busy ?? action.label}
        </Text>
      </View>
    </DimmingPressable>
  );
}

function Arrow() {
  const { fg } = useColors();
  return (
    <View aria-hidden className="shrink-0">
      <Icon name="chevron-forward" size={16} color={fg.icon} />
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

export function JobRow({
  swipe = [],
  forward,
  isPeeking,
  onSwiped,
  isLit = false,
  checked,
  ...row
}: JobRowProps) {
  if (checked !== undefined) return <ChosenRow {...row} checked={checked} />;
  // The row's own button does the same step already.
  const spoken = forward && !row.action ? [forward, ...swipe] : swipe;
  return (
    <SwipeRow actions={swipe} {...{ forward, isPeeking, onSwiped }}>
      <View className={isLit ? "bg-bg-brand-selected" : ""}>
        <Row {...row} spoken={spokenActions(spoken)} />
      </View>
    </SwipeRow>
  );
}

function ChosenRow({ checked, onPress, ...row }: JobRowProps & { checked: boolean }) {
  const { text } = useColors();
  const { title, line, end } = row;
  return (
    <DimmingPressable
      role="checkbox"
      aria-checked={checked}
      aria-label={[title, line, end?.top, end?.under].filter(Boolean).join(", ")}
      onPress={onPress}
      className={`flex-row items-center ps-4 ${checked ? "bg-bg-brand-selected" : ""}`}
    >
      <View
        aria-hidden
        className={`size-5 shrink-0 items-center justify-center rounded-[5px] border ${checked ? "border-fg-brand bg-fg-brand" : "border-border-strong bg-bg-surface"}`}
      >
        {checked ? <Icon name="check" size={14} color={text.onAction} /> : null}
      </View>
      <View className="min-w-0 flex-1" aria-hidden>
        <Row {...row} spoken={{}} />
      </View>
    </DimmingPressable>
  );
}

function Words({
  title,
  mark,
  live,
  line,
  lineColor,
  typed,
  note,
}: Pick<JobRowProps, "title" | "mark" | "live" | "line" | "lineColor" | "typed" | "note">) {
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
          <FoundText text={title} typed={typed} />
        </Text>
        {live ? <LiveDot /> : null}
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
          <FoundText text={line} typed={typed && foundPart(title, typed) ? undefined : typed} />
        </Text>
      ) : null}
      {note ? (
        <Text numberOfLines={lines && 2} className="font-sans text-body-small text-text-secondary">
          {note}
        </Text>
      ) : null}
    </>
  );
}

/** The person's picture, then the words. */
function Start({
  avatar,
  hasAction,
  ...words
}: Pick<
  JobRowProps,
  "avatar" | "title" | "mark" | "live" | "line" | "lineColor" | "typed" | "note"
> & {
  hasAction: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  return (
    <View
      className="min-w-0 shrink grow flex-row items-center gap-3"
      // Beside a button they stand in a column of their own, where a basis would be their height.
      style={hasAction ? undefined : { flexBasis: WORDS * fontScale }}
    >
      {avatar ? (
        // The title says the name.
        <View aria-hidden>
          <Avatar name={avatar} size="md" />
        </View>
      ) : null}
      <View className="min-w-0 shrink grow">
        <Words {...words} />
      </View>
    </View>
  );
}

function Row({
  title,
  avatar,
  amount,
  mark,
  live,
  line,
  lineColor,
  typed,
  note,
  end,
  hasArrow = false,
  action,
  onPress,
  spoken,
}: Omit<JobRowProps, "swipe" | "forward" | "isPeeking" | "onSwiped" | "isLit" | "checked"> & {
  spoken: SpokenActions;
}) {
  const { fontScale } = useWindowDimensions();
  const words = (
    <Start {...{ title, avatar, mark, live, line, lineColor, typed, note }} hasAction={!!action} />
  );
  const basis = basisOf(amount, fontScale);
  const inside = "min-h-15 flex-row flex-wrap content-center items-center gap-x-3 px-4 py-2.5";
  if (action) {
    // A button inside a button can't be reached by VoiceOver, so they stand side by side.
    return (
      <View className={inside}>
        {onPress ? (
          <DimmingPressable
            {...spoken}
            role="button"
            aria-label={[title, live, mark, line, note, amount].filter(Boolean).join(", ")}
            onPress={onPress}
            className="min-w-0 shrink grow"
            style={basis}
          >
            {words}
          </DimmingPressable>
        ) : (
          <View {...spoken} accessible className="min-w-0 shrink grow" style={basis}>
            {words}
          </View>
        )}
        {/* The row's own button says it. */}
        {amount ? <Amount isHidden={onPress !== undefined}>{amount}</Amount> : null}
        <ActionButton action={action} isAlone={!amount} />
      </View>
    );
  }
  const row = (
    <>
      {words}
      {amount ? <Amount>{amount}</Amount> : null}
      {end ? <End {...end} /> : null}
      {hasArrow ? <Arrow /> : null}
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
      aria-label={[title, live, mark, line, note, end?.top, end?.under].filter(Boolean).join(", ")}
      onPress={onPress}
      className={inside}
    >
      {row}
    </DimmingPressable>
  );
}
