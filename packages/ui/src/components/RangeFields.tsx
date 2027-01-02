// Phone RangeFields (design/v4/servlex-look/customer-filters): the two ends of a range, each a white box with its name
// over what is typed. The app says what is wrong with them.
import { useState } from "react";
import { Text, View } from "react-native";
import { useColors } from "../look";
import { useAnnounce } from "../use-announce";
import { PlainInput } from "./PlainInput";

export type RangeValue = { from: string; to: string };

export type RangeFieldsProps = RangeValue & {
  /** What the two ends are of: read before each one's name. */
  label: string;
  words: RangeValue & { any: string };
  inputMode: "numeric" | "decimal";
  error?: string | undefined;
  onChange: (next: RangeValue) => void;
  /** The person left one of them. */
  onDone: () => void;
};

const LINE = "border-2 bg-bg-card";

export function RangeFields({
  label,
  words,
  inputMode,
  error,
  onChange,
  onDone,
  ...typed
}: RangeFieldsProps) {
  const colors = useColors();
  const [focused, setFocused] = useState<keyof RangeValue | null>(null);
  useAnnounce(error);
  const lineOf = (end: keyof RangeValue) => {
    if (error) return "border-status-danger";
    return focused === end ? "border-border-brand" : "border-transparent";
  };
  return (
    <View className="gap-1.5">
      <View className="flex-row gap-3">
        {(["from", "to"] as const).map((end) => (
          <View
            key={end}
            className={`min-w-0 flex-1 rounded-card px-3.5 pt-2 ${LINE} ${lineOf(end)}`}
          >
            {/* The field says its name itself. */}
            <Text aria-hidden className="font-sans text-caption text-text-tertiary">
              {words[end]}
            </Text>
            <PlainInput
              aria-label={`${label}, ${words[end]}`}
              value={typed[end]}
              placeholder={words.any}
              placeholderTextColor={colors.text.tertiary}
              inputMode={inputMode}
              maxLength={12}
              selectTextOnFocus
              onChangeText={(text) => onChange({ ...typed, [end]: text })}
              onFocus={() => setFocused(end)}
              onBlur={() => {
                setFocused(null);
                onDone();
              }}
              className="min-h-11 w-full py-0 font-sans text-title text-text-primary"
            />
          </View>
        ))}
      </View>
      {error ? (
        <Text role="alert" className="px-1 font-sans text-caption text-status-danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
