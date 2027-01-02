// Phone ChoiceChips (design/v4/ux-review/phone-new-job.png): one pick from a few words (job type, lead
// source, payment method). Tapping the picked one clears it.
import { type ReactNode, useState } from "react";
import { Pressable, type PressableProps, ScrollView, Text, View } from "react-native";
import { useNewGroups } from "../group-look";
import { RoundPill } from "./RoundPill";

/** The page's own side room, given back so the first and last chip stand on the page's edge. */
const ONE_LINE = { paddingHorizontal: 16, gap: 8 } as const;

export interface Choice<T extends string> {
  value: T;
  label: string;
  /** A person's letters before their name, in the Servlex look. */
  avatar?: string;
}

export function ChoiceChips<T extends string>({
  label,
  choices,
  picked,
  onPick,
  error,
  disabled = false,
  more,
  oneLine = false,
  hideLabel = false,
  onCard = false,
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
  /** One line that moves sideways, out to the page's edges (names can be many and long). */
  oneLine?: boolean;
  /** Keeps the label for screen readers only: what stands over the chips says it already. */
  hideLabel?: boolean;
  /** The chips stand on a white card, not on the page. */
  onCard?: boolean;
}) {
  const isNew = useNewGroups();
  return (
    <View role="radiogroup" aria-label={label} className="gap-1.5">
      {hideLabel ? null : (
        <Text
          className={`font-sans ${isNew ? "px-1 text-title leading-[24px] text-text-primary" : "text-label font-[500] text-text-secondary"}`}
        >
          {label}
        </Text>
      )}
      {/* The chips are 40 high in a 44 target, so the rows keep 8 between them. */}
      <Line isOne={oneLine}>
        {choices.map((choice) => {
          const on = choice.value === picked;
          return (
            <Chip
              key={choice.value}
              label={choice.label}
              {...(choice.avatar && { avatar: choice.avatar })}
              on={on}
              onCard={onCard}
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
            onCard={onCard}
            role="button"
            disabled={disabled}
            onPress={more.onMore}
          />
        ) : null}
      </Line>
      {error ? (
        <Text role="alert" aria-live="polite" className="font-sans text-caption text-status-danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function Line({ isOne, children }: { isOne: boolean; children: ReactNode }) {
  if (!isOne) return <View className="-my-0.5 flex-row flex-wrap gap-x-2 gap-y-1">{children}</View>;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      className="-mx-4 -my-0.5"
      contentContainerStyle={ONE_LINE}
    >
      {children}
    </ScrollView>
  );
}

type ChipProps = Omit<PressableProps, "children" | "style"> & {
  label: string;
  on: boolean;
  onCard: boolean;
  avatar?: string;
};

function Chip(props: ChipProps) {
  return useNewGroups() ? <RoundPill {...props} /> : <LinedChip {...props} />;
}

function LinedChip({ label, on, avatar: _avatar, onCard: _onCard, ...props }: ChipProps) {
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
