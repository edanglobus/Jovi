// Phone SideRow and SwitchRow (design/v4/servlex-look/new-job-and-who-goes, 2): SideField's twins for what is pressed
// and not typed. The name at the start, and its value or a switch at the end.
import { Switch, Text, View } from "react-native";
import { useColors } from "../look";
import { useAnnounce } from "../use-announce";
import { DimmingPressable } from "./PressArea";

export type SideRowProps = {
  label: string;
  /** Empty: nothing is set, and `placeholder` says what a press does ("Add"). */
  value: string;
  placeholder: string;
  /** What it opens stands under it. */
  isOpen: boolean;
  onPress: () => void;
};

const ROW =
  "min-h-12 flex-row flex-wrap content-center items-center justify-between gap-x-4 px-4 py-1.5";

export function SideRow({ label, value, placeholder, isOpen, onPress }: SideRowProps) {
  return (
    <DimmingPressable
      role="button"
      aria-label={`${label}, ${value || placeholder}`}
      aria-expanded={isOpen}
      onPress={onPress}
      className={ROW}
    >
      <Text className="font-sans text-body text-text-secondary">{label}</Text>
      <Text
        className={`font-sans text-[16px] leading-[22px] ${value ? "font-[500] text-text-primary" : "text-text-tertiary"}`}
      >
        {value || placeholder}
      </Text>
    </DimmingPressable>
  );
}

export type SwitchRowProps = {
  label: string;
  hint?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  error?: string | undefined;
};

export function SwitchRow({ label, hint, value, onValueChange, error }: SwitchRowProps) {
  const { status, border } = useColors();
  useAnnounce(error);
  return (
    <View className={ROW}>
      <View className="min-w-0 shrink grow basis-32">
        {/* The switch says its name itself. */}
        <Text aria-hidden className="font-sans text-body text-text-secondary">
          {label}
        </Text>
        {error ? (
          <Text role="alert" className="font-sans text-caption text-status-danger">
            {error}
          </Text>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ true: status.success, false: border.strong }}
      />
    </View>
  );
}
