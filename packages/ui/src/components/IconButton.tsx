// Figma "Components · Icon Buttons" (node 42:418): Style x Size. The back button on login
// screens is Plain 48 with chevron-left.

import { Pressable, StyleSheet } from "react-native";
import { themed } from "../look";
import { radius } from "../tokens";
import { Icon, type IconName } from "./Icon";

export type IconButtonStyle = "plain" | "tinted" | "filled" | "bare";
export type IconButtonSize = 36 | 44 | 48;
export type IconButtonIcon = IconName;

export interface IconButtonProps {
  icon: IconButtonIcon;
  /** Required: an icon has no words for a screen reader. */
  accessibilityLabel: string;
  onPress: () => void;
  look?: IconButtonStyle;
  size?: IconButtonSize;
  /** Its press is on its way: read aloud. The caller refuses the next press. */
  busy?: boolean;
  disabled?: boolean;
}

const useLooks = themed(
  (colors): Record<IconButtonStyle, { background: string; border: string; ink: string }> => ({
    plain: {
      background: colors.legacy.surface,
      border: colors.legacy.separator,
      ink: colors.legacy.ink,
    },
    tinted: {
      background: colors.legacy.accentSoft,
      border: colors.legacy.accentSoft,
      ink: colors.legacy.accent,
    },
    filled: {
      background: colors.legacy.ink,
      border: colors.legacy.ink,
      ink: colors.legacy.surface,
    },
    // Quiet, with no box: the X of a card.
    bare: { background: "transparent", border: "transparent", ink: colors.legacy.inkMuted },
  }),
);

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  look = "plain",
  size = 48,
  busy = false,
  disabled = false,
}: IconButtonProps) {
  const colorsFor = useLooks()[look];
  // Smaller buttons keep a 44 pt tap (ui-and-design.md).
  const slop = Math.max(0, (44 - size) / 2);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      aria-busy={busy}
      aria-disabled={disabled}
      disabled={disabled}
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
        disabled && styles.disabled,
      ]}
    >
      <Icon name={icon} color={colorsFor.ink} />
    </Pressable>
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
  disabled: { opacity: 0.5 },
});
