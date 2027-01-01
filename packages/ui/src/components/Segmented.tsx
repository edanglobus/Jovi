// Phone Segmented (design/v4/ux-review/phone-new-job.png): a 36 high gray track in a 44 high row, so
// each option is a full target.
import { useState } from "react";
import { Text, useWindowDimensions, View, type ViewProps } from "react-native";
import { useNewGroups } from "../group-look";
import { haptic } from "../haptic";
import type { NativeProps } from "../native-props";
import { LINE_SHADOW } from "../shadows";
import { DimmingPressable } from "./PressArea";

export type SegmentedOption<T extends string> = { value: T; label: string };

export type SegmentedProps<T extends string> = Omit<NativeProps<ViewProps>, "children"> & {
  /** Names the group for screen readers, e.g. "When". */
  label: string;
  /** In a form: the label shows over it, as an Input's. */
  field?: boolean;
  options: readonly SegmentedOption<T>[];
  /** `null`: none is picked. */
  value?: T | null;
  defaultValue?: T;
  onValueChange?: (value: T) => void;
  disabled?: boolean;
  /** The parts of a page in the Servlex look: round, and each part as wide as its word needs. */
  isRound?: boolean;
};

/** Above this text size three words no longer fit side by side in equal parts. */
const EQUAL_PARTS_UP_TO = 1.1;

export function Segmented<T extends string>({
  label,
  field = false,
  options,
  value,
  defaultValue,
  onValueChange,
  disabled = false,
  isRound = false,
  ...props
}: SegmentedProps<T>) {
  const [own, setOwn] = useState(defaultValue);
  const picked = value === undefined ? own : value;
  // In a form each part takes the room of its word, and the last ones go to a new line.
  const wraps = useWindowDimensions().fontScale > EQUAL_PARTS_UP_TO && (field || isRound);
  const corners =
    isRound && !wraps ? "rounded-full" : isRound ? "rounded-sheet" : "rounded-control";
  const labelLook = useNewGroups()
    ? "px-1 pb-1 text-title leading-[24px] text-text-primary"
    : "text-label font-[500] text-text-secondary";
  const pick = (next: T) => {
    if (next === picked) return;
    haptic("tick");
    setOwn(next);
    onValueChange?.(next);
  };
  const group = (
    <View
      {...props}
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled}
      className={`min-h-11 flex-row px-0.5 ${wraps ? "flex-wrap" : ""} ${disabled ? "opacity-50" : "opacity-100"}`}
    >
      <View aria-hidden className={`absolute inset-x-0 inset-y-1 ${corners} bg-bg-selected`} />
      {options.map((option) => (
        <Segment
          key={option.value}
          label={option.label}
          picked={option.value === picked}
          disabled={disabled}
          wraps={wraps}
          isRound={isRound}
          onPress={() => pick(option.value)}
        />
      ))}
    </View>
  );
  if (!field) return group;
  return (
    <View className="gap-0.5">
      {/* The group says its label itself. */}
      <Text aria-hidden className={`font-sans ${labelLook}`}>
        {label}
      </Text>
      {group}
    </View>
  );
}

type SegmentProps = {
  label: string;
  picked: boolean;
  disabled: boolean;
  wraps: boolean;
  isRound: boolean;
  onPress: () => void;
};

function Segment({ label, picked, disabled, wraps, isRound, onPress }: SegmentProps) {
  return (
    <DimmingPressable
      role="radio"
      aria-checked={picked}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-11 px-0.5 py-1.5 ${wraps || isRound ? "grow basis-auto" : "min-w-0 flex-1"}`}
    >
      <View
        style={picked ? LINE_SHADOW : undefined}
        className={`grow items-center justify-center ${isRound ? "rounded-full px-2.5" : "rounded-badge px-1.5"} ${picked ? "bg-bg-surface" : "bg-transparent"}`}
      >
        <Text
          className={`text-center font-sans text-label ${picked ? "text-text-primary" : "text-text-tertiary"}`}
        >
          {label}
        </Text>
      </View>
    </DimmingPressable>
  );
}
