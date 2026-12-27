// The v3 button of today's screens: B351-B354 move them to Button, B355 deletes it.
// Figma "Components · Buttons" (node 42:270): Variant x Size x State. Primary and Accent (blue, spec
// 2026-12-27-0140) are the one main action per screen, Tinted (white, hairline) for
// second actions, Ghost for links, Destructive for cancel and delete. Outline (surface, hairline
// border, ink text) opens a second screen, as Owner job's Edit job (B311, design 252:8929). Large
// buttons fill the width.
import { ActivityIndicator, Pressable, StyleSheet, Text, type TextStyle } from "react-native";
import { themed, useColors } from "../look";
import { radius, space, textStyles } from "../tokens";

export type LegacyButtonVariant =
  | "primary"
  | "accent"
  | "tinted"
  | "ghost"
  | "destructive"
  | "outline";
export type LegacyButtonSize = "large" | "medium" | "small";

export interface LegacyButtonProps {
  label: string;
  onPress: () => void;
  variant?: LegacyButtonVariant;
  size?: LegacyButtonSize;
  disabled?: boolean;
  /** Shows a spinner and blocks taps while an action runs. */
  loading?: boolean;
  /** Screen reader text when the label alone is not clear. */
  accessibilityLabel?: string;
}

const useFills = themed(
  (colors): Record<LegacyButtonVariant, { background: string; text: string; border?: string }> => ({
    primary: { background: colors.action.primary, text: colors.text.onAction },
    accent: { background: colors.action.primary, text: colors.text.onAction },
    tinted: {
      background: colors.legacy.surface,
      text: colors.legacy.accent,
      border: colors.legacy.separator,
    },
    ghost: { background: "transparent", text: colors.legacy.accent },
    destructive: { background: colors.action.destructive, text: colors.text.onAction },
    outline: {
      background: colors.legacy.surface,
      text: colors.legacy.ink,
      border: colors.legacy.separator,
    },
  }),
);

const sizes: Record<
  LegacyButtonSize,
  { height: number; paddingHorizontal: number; text: TextStyle }
> = {
  large: { height: 54, paddingHorizontal: space.xl, text: textStyles.headline },
  medium: { height: 44, paddingHorizontal: space.lg, text: textStyles.headline },
  small: { height: 32, paddingHorizontal: space.md, text: textStyles.subhead },
};

// Small buttons look 32 high but still take a 44 pt tap (ui-and-design.md).
const smallHitSlop = { top: 6, bottom: 6 };

export function LegacyButton({
  label,
  onPress,
  variant = "primary",
  size = "large",
  disabled = false,
  loading = false,
  accessibilityLabel,
}: LegacyButtonProps) {
  const fills = useFills();
  const { border, text } = useColors();
  // The main button while it is off is gray, as Button's.
  const isOff = disabled && !loading;
  const isGray = isOff && (variant === "primary" || variant === "accent");
  const look = isGray ? { background: border.default, text: text.tertiary } : fills[variant];
  const shape = sizes[size];
  const blocked = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: blocked, busy: loading }}
      disabled={blocked}
      onPress={onPress}
      hitSlop={size === "small" ? smallHitSlop : undefined}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: shape.height,
          paddingHorizontal: shape.paddingHorizontal,
          backgroundColor: look.background,
          ...(look.border ? { borderWidth: 1, borderColor: look.border } : {}),
          alignSelf: size === "large" ? "stretch" : "flex-start",
        },
        pressed && styles.pressed,
        isOff && !isGray && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={look.text} />
      ) : (
        <Text style={[shape.text, styles.label, { color: look.text }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: "center", justifyContent: "center", borderRadius: radius.sm },
  // Two lines with large text.
  label: { textAlign: "center" },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.45 },
});
