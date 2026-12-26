// Phone StepRow (design/v4/v0-release/phone-get-started.png): one step of a checklist. Done: a check
// and the title struck through. Open: its number, then Start or a chevron.

import { type ReactNode, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useColors } from "../look";
import { Icon } from "./Icon";

export type StepRowProps = {
  number: number;
  title: string;
  /** Opens nothing. Say it in `label` too: a struck line is not read aloud. */
  done?: boolean;
  /** Read aloud in place of the title. */
  label?: string;
  /** The next step's Button; then the row itself is no button. */
  end?: ReactNode;
  /** Opens the step: the whole row is the button. */
  onPress?: (() => void) | undefined;
};

const ROW = "min-h-11 flex-row items-center gap-3 rounded-control";

/** Decorative: the place in the list, or the check. */
function Mark({ number, done }: { number: number; done: boolean }) {
  const colors = useColors();
  return (
    <View
      aria-hidden
      className={`min-h-6 min-w-6 items-center justify-center rounded-full border ${done ? "border-transparent bg-bg-page" : "border-border-strong bg-bg-surface"}`}
    >
      {done ? (
        <Icon name="check" size={16} color={colors.text.secondary} />
      ) : (
        <Text className="font-sans text-caption font-[600] tabular-nums text-text-tertiary">
          {number}
        </Text>
      )}
    </View>
  );
}

export function StepRow({ number, title, done = false, label, end, onPress }: StepRowProps) {
  const colors = useColors();
  const [pressed, setPressed] = useState(false);
  const words = (
    <>
      <Mark number={number} done={done} />
      <Text
        className={`min-w-0 flex-1 font-sans text-body ${done ? "text-text-tertiary line-through" : "font-[500] text-text-primary no-underline"}`}
      >
        {title}
      </Text>
    </>
  );
  if (done) {
    return (
      <View accessible aria-label={label ?? title} className={ROW}>
        {words}
      </View>
    );
  }
  if (end || !onPress) {
    return (
      <View className={ROW}>
        {words}
        {end}
      </View>
    );
  }
  return (
    <Pressable
      role="button"
      aria-label={label ?? title}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      className={`${ROW} ${pressed ? "bg-bg-selected" : "bg-transparent"}`}
    >
      {words}
      <View aria-hidden>
        <Icon name="chevron-forward" color={colors.fg.icon} />
      </View>
    </Pressable>
  );
}
