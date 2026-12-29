// Phone FilterChips (design/v4/calendar-customers/phone-jobs.png): one row of chips that narrows a list
// and scrolls sideways. ChoiceChips is the form field; this one has no label on screen.
import type { StepColor } from "@jovi/shared";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useNewGroups } from "../group-look";
import { RoundPill } from "./RoundPill";

export interface FilterChip {
  id: string;
  label: string;
  on: boolean;
  /** On a page of the Servlex look a pressed one has the color of what it shows; left out: blue. */
  color?: StepColor | undefined;
}

export type FilterChipsProps = {
  /** Names the row for a screen reader. */
  label: string;
  chips: readonly FilterChip[];
  onPress: (id: string) => void;
};

export function FilterChips({ label, chips, onPress }: FilterChipsProps) {
  const isNew = useNewGroups();
  return (
    // Out to the page's edges, so a chip that does not fit is cut there and not in the air.
    <View role="group" aria-label={label} className="-mx-4">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-row gap-2 px-4">
          {chips.map((chip) =>
            isNew ? (
              <RoundPill
                key={chip.id}
                label={chip.label}
                on={chip.on}
                color={chip.color}
                role="button"
                aria-selected={chip.on}
                onPress={() => onPress(chip.id)}
              />
            ) : (
              <Chip key={chip.id} chip={chip} onPress={() => onPress(chip.id)} />
            ),
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Chip({ chip, onPress }: { chip: FilterChip; onPress: () => void }) {
  const [pressed, setPressed] = useState(false);
  // The look of a chosen ChoiceChips chip: one look for "chosen" (spec 2026-12-27-0140).
  const look = chip.on ? "border-border-brand" : "border-border-strong";
  const words = chip.on ? "text-text-link" : "text-text-secondary";
  const rest = chip.on ? "bg-status-info-bg" : "bg-bg-surface";
  return (
    <Pressable
      role="button"
      aria-selected={chip.on}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      className="min-h-11 min-w-11 justify-center"
    >
      <View
        className={`min-h-9 items-center justify-center rounded-full border px-3.5 py-1 ${look} ${pressed ? "bg-bg-selected" : rest}`}
      >
        <Text className={`font-sans text-label font-[500] ${words}`}>{chip.label}</Text>
      </View>
    </Pressable>
  );
}
