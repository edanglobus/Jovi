// Phone FilterChips (design/v4/calendar-customers/phone-jobs.png): one row of chips that narrows a list
// and scrolls sideways. ChoiceChips is the form field; this one has no label on screen.
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { LINE_SHADOW } from "../shadows";

export interface FilterChip {
  id: string;
  label: string;
  on: boolean;
}

export type FilterChipsProps = {
  /** Names the row for a screen reader. */
  label: string;
  chips: readonly FilterChip[];
  onPress: (id: string) => void;
};

export function FilterChips({ label, chips, onPress }: FilterChipsProps) {
  return (
    // Out to the page's edges, so a chip that does not fit is cut there and not in the air.
    <View role="group" aria-label={label} className="-mx-4">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-row gap-2 px-4">
          {chips.map((chip) => (
            <Chip key={chip.id} chip={chip} onPress={() => onPress(chip.id)} />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function Chip({ chip, onPress }: { chip: FilterChip; onPress: () => void }) {
  const [pressed, setPressed] = useState(false);
  const look = chip.on ? "border-border-strong" : "border-border-default";
  const words = chip.on ? "font-[600] text-text-primary" : "font-[500] text-text-secondary";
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
        style={chip.on ? LINE_SHADOW : undefined}
        className={`min-h-9 items-center justify-center rounded-full border px-3.5 py-1 ${look} ${pressed ? "bg-bg-selected" : "bg-bg-surface"}`}
      >
        <Text className={`font-sans text-label ${words}`}>{chip.label}</Text>
      </View>
    </Pressable>
  );
}
