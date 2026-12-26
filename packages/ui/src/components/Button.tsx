// Phone Button (Figma 287:448): the web's four looks, xl by default. The target is at least 44 by
// 44, so sm and md take 44 of height around a smaller look.
import type { ComponentProps } from "react";
import {
  ActivityIndicator,
  Animated,
  type GestureResponderEvent,
  Pressable,
  type StyleProp,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import type { IconName } from "../icons/names";
import { type ThemeColors, useColors } from "../look";
import { usePressScale } from "../motion/use-press-scale";
import type { NativeProps } from "../native-props";
import { LINE_SHADOW, RAISED_SHADOW } from "../shadows";
import { Icon } from "./Icon";

export type ButtonVariant = "primary" | "secondary" | "tertiary" | "destructive";
export type ButtonSize = "sm" | "md" | "xl";

export type ButtonProps = Omit<
  NativeProps<ComponentProps<typeof Pressable>>,
  "children" | "style"
> & {
  /** The label. */
  children: string;
  /** primary (white, ink border, one per view), secondary (white, gray line), tertiary (blue, no fill), destructive (red). */
  variant?: ButtonVariant;
  /** sm 36, md 40, xl 48. */
  size?: ButtonSize;
  /** Icon before the label. */
  icon?: IconName;
  /** A spinner in the icon's place; a press does nothing. */
  loading?: boolean;
  /** Layout only (margin, flex). */
  style?: StyleProp<ViewStyle>;
};

type Look = { box: string; rest: string; pressed: string; text: string };

const LOOKS: Record<ButtonVariant, Look> = {
  primary: {
    box: "border-text-primary",
    rest: "bg-bg-surface",
    pressed: "bg-bg-selected",
    text: "font-[600] text-text-primary",
  },
  secondary: {
    box: "border-border-strong",
    rest: "bg-bg-surface",
    pressed: "bg-bg-selected",
    text: "font-[500] text-text-secondary",
  },
  tertiary: {
    box: "border-transparent",
    rest: "bg-transparent",
    pressed: "bg-bg-brand-subtle",
    text: "font-[600] text-text-link",
  },
  destructive: {
    box: "border-transparent",
    rest: "bg-action-destructive",
    pressed: "bg-action-destructive-pressed",
    text: "font-[600] text-text-on-action",
  },
};

/** The icon's and the spinner's, which take no class. */
const ICON_COLORS = {
  primary: "primary",
  secondary: "secondary",
  tertiary: "link",
  destructive: "onAction",
} as const satisfies Record<ButtonVariant, keyof ThemeColors["text"]>;

const SHADOWS: Partial<Record<ButtonVariant, ViewStyle>> = {
  primary: RAISED_SHADOW,
  secondary: LINE_SHADOW,
};

const SIZES: Record<ButtonSize, { box: string; text: string; icon: number }> = {
  sm: { box: "min-h-9 px-3.5", text: "text-label", icon: 16 },
  md: { box: "min-h-10 px-4", text: "text-label", icon: 20 },
  xl: { box: "min-h-12 px-5", text: "text-body", icon: 20 },
};

const fade = (variant: ButtonVariant) => (variant === "destructive" ? "opacity-50" : "opacity-45");

type StartProps = {
  icon: IconName | undefined;
  size: number;
  loading: boolean;
  color: string;
};

function Start({ icon, size, loading, color }: StartProps) {
  if (loading) return <ActivityIndicator size="small" color={color} />;
  if (!icon) return null;
  return (
    <View aria-hidden>
      <Icon name={icon} size={size} color={color} />
    </View>
  );
}

export function Button({
  children,
  variant = "primary",
  size = "xl",
  icon,
  loading = false,
  disabled,
  onPressIn,
  onPressOut,
  ...props
}: ButtonProps) {
  const press = usePressScale();
  const color = useColors().text[ICON_COLORS[variant]];
  const look = LOOKS[variant];
  const shape = SIZES[size];
  const blocked = Boolean(disabled) || loading;
  return (
    <Pressable
      role="button"
      {...props}
      disabled={blocked}
      aria-disabled={blocked}
      aria-busy={loading}
      className="min-h-11 min-w-11 justify-center"
      onPressIn={(event: GestureResponderEvent) => {
        press.onPressIn();
        onPressIn?.(event);
      }}
      onPressOut={(event: GestureResponderEvent) => {
        press.onPressOut();
        onPressOut?.(event);
      }}
    >
      {({ pressed }) => (
        <Animated.View style={press.style}>
          <View
            className={`flex-row items-center justify-center gap-2 rounded-full border py-1 ${look.box} ${pressed ? look.pressed : look.rest} ${shape.box} ${disabled ? fade(variant) : "opacity-100"}`}
            style={SHADOWS[variant]}
          >
            <Start icon={icon} size={shape.icon} loading={loading} color={color} />
            <Text className={`shrink text-center font-sans ${shape.text} ${look.text}`}>
              {children}
            </Text>
          </View>
        </Animated.View>
      )}
    </Pressable>
  );
}
