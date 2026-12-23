// Phone ChoiceChips (design/v4/ux-review/phone-new-job.png): one pick from a few words (job type, lead
// source, payment method). Tapping the picked one clears it.
import { useState } from "react";
import { Pressable, type PressableProps, Text, View } from "react-native";

export interface Choice<T extends string> {
  value: T;
  label: string;
}

export function ChoiceChips<T extends string>({
  label,
  choices,
  picked,
  onPick,
  error,
  disabled = false,
  more,
}: {
  label: string;
  choices: readonly Choice<T>[];
  picked: T | null;
  onPick: (value: T | null) => void;
  error?: string | undefined;
  /** Read-only: the pick shows but taps do nothing (e.g. after it was sent). */
  disabled?: boolean;
  /** A last chip that brings the rest of the choices ("More"). */
  more?: { label: string; onMore: () => void } | undefined;
}) {
  return (
    <View role="radiogroup" aria-label={label} className="gap-1.5">
      <Text className="font-sans text-label font-[500] text-text-secondary">{label}</Text>
      {/* The chips are 40 high in a 44 target, so the rows keep 8 between them. */}
      <View className="-my-0.5 flex-row flex-wrap gap-x-2 gap-y-1">
        {choices.map((choice) => {
          const on = choice.value === picked;
          return (
            <Chip
              key={choice.value}
              label={choice.label}
              on={on}
              role="radio"
              aria-checked={on}
              aria-disabled={disabled}
              disabled={disabled}
              onPress={() => onPick(on ? null : choice.value)}
            />
          );
        })}
        {more ? (
          <Chip
            label={more.label}
            on={false}
            role="button"
            disabled={disabled}
            onPress={more.onMore}
          />
        ) : null}
      </View>
      {error ? (
        <Text role="alert" aria-live="polite" className="font-sans text-caption text-status-danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function Chip({ label, on, ...props }: PressableProps & { label: string; on: boolean }) {
  const [pressed, setPressed] = useState(false);
  const rest = pressed ? "bg-bg-selected" : "bg-bg-surface";
  return (
    <Pressable
      {...props}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      className="min-h-11 max-w-full justify-center"
    >
      <View
        className={`min-h-10 justify-center rounded-full border px-4 py-1.5 ${on ? "border-border-brand bg-status-info-bg" : `border-border-strong ${rest}`}`}
      >
        <Text
          className={`font-sans text-label font-[500] ${on ? "text-text-link" : "text-text-secondary"}`}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}
