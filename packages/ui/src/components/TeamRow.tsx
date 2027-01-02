// Phone TeamRow (design/v4/servlex-look/new-job-and-who-goes, 2): a person who can get a job, with their day as a
// thin line: what they have, and where this job would be. TeamHours goes under the last row.
import type { StepColor } from "@jovi/shared";
import { useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { useColors } from "../look";
import { Avatar } from "./Avatar";
import { Icon } from "./Icon";

export type DayPart = {
  id: string;
  color: StepColor;
  /** Percent of the hours shown. */
  start: number;
  width: number;
};

export type TeamDay = {
  parts: readonly DayPart[];
  /** Where this job would be. */
  job: { start: number; width: number };
  /** The time now; null on another day. */
  now: number | null;
};

export type TeamRowProps = {
  name: string;
  /** In place of the name's own letters: whose picture it is ("Sam Cole" of "I'll take it"). */
  avatar: string;
  /** "Free", "Busy until 4:45". */
  word: string;
  tone: "good" | "warning" | "neutral";
  day: TeamDay | null;
  /** All a screen reader hears after the name. */
  spoken?: string | undefined;
} & (
  | { checked: boolean; onPress: () => void; disabled?: boolean; button?: never }
  | { checked?: never; onPress?: never; disabled?: never; button?: TeamRowButton | undefined }
);

type TeamRowButton = { label: string; spoken: string; onPress: () => void; disabled?: boolean };

const TONES = {
  good: "text-status-success",
  warning: "text-status-warning",
  neutral: "text-text-tertiary",
} as const;
const END = "ms-3 w-20 items-end";

function DayLine({ parts, job, now, isPicked }: TeamDay & { isPicked: boolean }) {
  const { step, border, text } = useColors();
  return (
    <View aria-hidden className="h-4 justify-center">
      <View className="h-1.5 rounded-full bg-bg-selected" />
      {parts.map(({ id, color, start, width }) => (
        <View
          key={id}
          className="absolute h-1.5 rounded-full"
          style={{ start: `${start}%`, width: `${width}%`, backgroundColor: step[color] }}
        />
      ))}
      <View
        className={`absolute h-3 rounded-full border ${isPicked ? "border-solid bg-action-primary" : "border-dashed bg-bg-card"}`}
        style={{
          start: `${job.start}%`,
          width: `${job.width}%`,
          borderColor: border.brand,
        }}
      />
      {now === null ? null : (
        <View
          className="absolute h-4 w-0.5 rounded-full"
          style={{ start: `${now}%`, backgroundColor: text.primary }}
        />
      )}
    </View>
  );
}

export function TeamRow(props: TeamRowProps) {
  const { name, avatar, word, tone, day, spoken = word } = props;
  const { text } = useColors();
  const { fontScale } = useWindowDimensions();
  const [pressed, setPressed] = useState(false);
  const isPicked = props.checked === true;
  // Large text: the word goes under the name.
  const words = fontScale > 1.3 ? "" : "flex-row items-baseline justify-between gap-2";
  const inside = (
    <>
      <View aria-hidden>
        <Avatar name={avatar} size="lg" />
      </View>
      <View className="min-w-0 flex-1 gap-0.5">
        <View className={words}>
          <Text className="shrink font-sans text-body font-[600] text-text-primary">{name}</Text>
          <Text className={`font-sans text-body-small tabular-nums ${TONES[tone]}`}>{word}</Text>
        </View>
        {day ? <DayLine {...day} isPicked={isPicked} /> : null}
      </View>
    </>
  );
  const row = "min-h-14 flex-row items-center gap-3 px-3 py-2";
  if (props.onPress) {
    return (
      <Pressable
        role="checkbox"
        aria-label={`${name}, ${spoken}`}
        aria-checked={isPicked}
        aria-disabled={props.disabled}
        disabled={props.disabled}
        onPress={props.onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        className={`${row} ${pressed ? "bg-bg-selected" : isPicked ? "bg-status-info-bg" : ""}`}
      >
        {inside}
        <View aria-hidden className={END}>
          <View
            className={`size-6 items-center justify-center rounded-[7px] border ${isPicked ? "border-fg-brand bg-fg-brand" : "border-border-strong"}`}
          >
            {isPicked ? <Icon name="check" size={16} color={text.onAction} /> : null}
          </View>
        </View>
      </Pressable>
    );
  }
  return (
    <View className={row}>
      <View
        accessible
        aria-label={`${name}, ${spoken}`}
        className="min-w-0 flex-1 flex-row items-center gap-3"
      >
        {inside}
      </View>
      <RowEnd button={props.button} hasLine={day !== null} />
    </View>
  );
}

/** With a line the end stays free, so all the lines are as long. */
function RowEnd({ button, hasLine }: { button: TeamRowButton | undefined; hasLine: boolean }) {
  return button || hasLine ? (
    <View className={END}>{button ? <Take {...button} /> : null}</View>
  ) : null;
}

function Take({ label, spoken, onPress, disabled = false }: TeamRowButton) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      role="button"
      aria-label={spoken}
      disabled={disabled}
      aria-disabled={disabled}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      className={`min-h-11 min-w-20 justify-center ${pressed || disabled ? "opacity-60" : "opacity-100"}`}
    >
      <View className="min-h-9 items-center justify-center rounded-full bg-bg-brand-subtle px-3">
        <Text className="font-sans text-label font-[600] text-text-link">{label}</Text>
      </View>
    </Pressable>
  );
}

export type TeamHoursProps = {
  hours: readonly { text: string; at: number; isJob: boolean }[];
};

/** The hours under the lines, where the lines are. */
export function TeamHours({ hours }: TeamHoursProps) {
  return (
    <View aria-hidden className="h-7 flex-row gap-3 px-3">
      <View className="w-10" />
      <View className="flex-1">
        {hours.map(({ text, at, isJob }) => (
          <Text
            key={`${text}${at}`}
            numberOfLines={1}
            maxFontSizeMultiplier={1}
            className={`absolute font-sans text-caption ${isJob ? "font-[600] text-text-link" : "text-text-tertiary"}`}
            style={{ start: `${at}%` }}
          >
            {text}
          </Text>
        ))}
      </View>
      <View className={END} />
    </View>
  );
}
