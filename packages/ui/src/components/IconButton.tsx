// Figma "Components · Icon Buttons" (node 42:418): Style x Size. The back button on login
// screens is Plain 48 with chevron-left.
import { I18nManager, Pressable, StyleSheet, View } from "react-native";
import { colors, radius } from "../tokens";

export type IconButtonStyle = "plain" | "tinted" | "filled";
export type IconButtonSize = 36 | 44 | 48;
/** Icons drawn so far; more come with the screens that need them. */
export type IconButtonIcon = "chevron-back";

export interface IconButtonProps {
  icon: IconButtonIcon;
  /** Required: an icon has no words for a screen reader. */
  accessibilityLabel: string;
  onPress: () => void;
  look?: IconButtonStyle;
  size?: IconButtonSize;
}

const looks: Record<IconButtonStyle, { background: string; border: string; ink: string }> = {
  plain: { background: colors.surface, border: colors.separator, ink: colors.ink },
  tinted: { background: colors.accentSoft, border: colors.accentSoft, ink: colors.accent },
  filled: { background: colors.ink, border: colors.ink, ink: colors.surface },
};

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  look = "plain",
  size = 48,
}: IconButtonProps) {
  const colorsFor = looks[look];
  // Smaller buttons keep a 44 pt tap (ui-and-design.md).
  const slop = Math.max(0, (44 - size) / 2);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={slop}
      style={({ pressed }) => [
        styles.base,
        {
          width: size,
          height: size,
          backgroundColor: colorsFor.background,
          borderColor: colorsFor.border,
        },
        pressed && styles.pressed,
      ]}
    >
      {icon === "chevron-back" ? <ChevronBack color={colorsFor.ink} /> : null}
    </Pressable>
  );
}

// A chevron from the start and bottom borders of a square, turned 45 degrees so its corner points
// to the start side. In right-to-left the start border is on the right, so it turns the other way.
function ChevronBack({ color }: { color: string }) {
  return (
    <View
      style={[
        styles.chevron,
        {
          borderColor: color,
          transform: [{ rotate: I18nManager.isRTL ? "-45deg" : "45deg" }],
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 1,
  },
  pressed: { opacity: 0.85 },
  chevron: {
    width: 11,
    height: 11,
    borderStartWidth: 2,
    borderBottomWidth: 2,
    marginStart: 4,
  },
});
