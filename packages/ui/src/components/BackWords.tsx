// The way back in words over a big title ("Back", "Cancel"): the Servlex look of a sheet and of a form.
import { Text, View } from "react-native";
import { useColors } from "../look";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";

export type BackWordsProps = { label: string; onPress: () => void; disabled?: boolean };

export function BackWords({ label, onPress, disabled = false }: BackWordsProps) {
  const { text } = useColors();
  return (
    <DimmingPressable
      role="button"
      disabled={disabled}
      aria-disabled={disabled}
      onPress={onPress}
      className="-ms-1 min-h-11 flex-row items-center gap-1 shrink self-start pe-3"
    >
      <View aria-hidden>
        <Icon name="chevron-back" size={20} color={text.link} />
      </View>
      {/* One line: a customer's name may be long. */}
      <Text numberOfLines={1} className="shrink font-sans text-body text-text-link">
        {label}
      </Text>
    </DimmingPressable>
  );
}
