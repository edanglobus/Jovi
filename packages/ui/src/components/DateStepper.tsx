// Phone DateStepper (design/v4/insights/phone-my-month.png): the month or week shown, between two arrows.
// The web's twin.
import { Text, View } from "react-native";
import { useNewGroups } from "../group-look";
import { useColors } from "../look";
import { LINE_SHADOW } from "../shadows";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";

export type DateStep = {
  /** Read aloud, as "Month before". */
  label: string;
  /** Left out: nothing further that way, the arrow is off. */
  onPress?: (() => void) | undefined;
};

export type DateStepperProps = {
  /** "December", "Dec 14 to 20". */
  title: string;
  back: DateStep;
  forward: DateStep;
};

export function DateStepper({ title, back, forward }: DateStepperProps) {
  const isNew = useNewGroups();
  return (
    <View className="max-w-full flex-row items-center">
      {/* The look is 36 high; the arrows are pressed on 44. */}
      <View
        style={isNew ? undefined : LINE_SHADOW}
        className={`absolute inset-x-0 inset-y-1 rounded-full ${isNew ? "bg-bg-card" : "border border-border-strong bg-bg-surface"}`}
      />
      <Arrow step={back} icon="chevron-back" />
      <Text
        aria-live="polite"
        className="shrink text-center font-sans text-label tabular-nums text-text-primary"
      >
        {title}
      </Text>
      <Arrow step={forward} icon="chevron-forward" />
    </View>
  );
}

function Arrow({ step, icon }: { step: DateStep; icon: "chevron-back" | "chevron-forward" }) {
  const colors = useColors();
  const off = step.onPress === undefined;
  return (
    <DimmingPressable
      role="button"
      aria-label={step.label}
      disabled={off}
      onPress={step.onPress}
      className={`size-11 items-center justify-center ${off ? "opacity-35" : "opacity-100"}`}
    >
      <Icon name={icon} size={16} color={colors.text.secondary} />
    </DimmingPressable>
  );
}
