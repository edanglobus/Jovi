// Phone CountField (design/v4/servlex-look 32, "Add an item"): how many, as a row of a GroupCard. One less and one
// more, or typed between them.
import { Text, useWindowDimensions, View } from "react-native";
import { useColors } from "../look";
import { Icon } from "./Icon";
import { PlainInput } from "./PlainInput";
import { DimmingPressable } from "./PressArea";

export type CountFieldProps = {
  label: string;
  /** For a screen reader, when it says more ("Quantity of Smart lock"). */
  accessibilityLabel?: string;
  /** As typed. */
  value: string;
  /** Stands there while nothing is typed ("1"). */
  placeholder: string;
  onChangeText: (text: string) => void;
  /** Left out: no further that way. */
  less: { label: string; onPress?: (() => void) | undefined };
  more: { label: string; onPress?: (() => void) | undefined };
  /** Under the label, in red. */
  error?: string | undefined;
  /** A question among others: its name is not the title of anything. */
  isPlain?: boolean;
};

/** Three digits; it grows with the text. */
const WIDTH = 44;
const CENTER = { textAlign: "center", fontVariant: ["tabular-nums"] } as const;

export function CountField({
  label,
  accessibilityLabel = label,
  value,
  placeholder,
  onChangeText,
  less,
  more,
  error,
  isPlain = false,
}: CountFieldProps) {
  const { text } = useColors();
  const { fontScale } = useWindowDimensions();
  return (
    <View className="min-h-14 flex-row flex-wrap content-center items-center gap-x-3 px-4 py-1.5">
      <View className="min-w-0 shrink grow">
        {/* The field says its label itself. */}
        <Text
          aria-hidden
          className={`font-sans text-body ${isPlain ? "text-text-secondary" : "font-[600] text-text-primary"}`}
        >
          {label}
        </Text>
        {error ? (
          <Text
            role="alert"
            aria-live="polite"
            className="font-sans text-caption text-status-danger"
          >
            {error}
          </Text>
        ) : null}
      </View>
      <View className="flex-row items-center rounded-full bg-bg-selected">
        <By {...less} icon="minus" />
        <PlainInput
          aria-label={accessibilityLabel}
          accessibilityHint={error}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={text.primary}
          inputMode="numeric"
          selectTextOnFocus
          maxLength={6}
          style={[CENTER, { width: WIDTH * Math.max(1, fontScale) }]}
          className="min-h-11 p-0 font-sans text-[16px] font-[600] text-text-primary"
        />
        <By {...more} icon="plus" />
      </View>
    </View>
  );
}

function By({ label, onPress, icon }: CountFieldProps["less"] & { icon: "minus" | "plus" }) {
  const { text } = useColors();
  const isOff = onPress === undefined;
  return (
    <DimmingPressable
      role="button"
      aria-label={label}
      disabled={isOff}
      onPress={onPress}
      className={`size-11 items-center justify-center ${isOff ? "opacity-35" : "opacity-100"}`}
    >
      <Icon name={icon} size={16} color={text.link} />
    </DimmingPressable>
  );
}
