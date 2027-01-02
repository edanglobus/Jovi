// Phone Button (Figma 287:448, blue since spec 2026-12-27-0140), xl by default. Its target is at least
// 44 by 44, so sm and md take 44 of height around a smaller look.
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
import { useNewGroups, useOnWhiteCard } from "../group-look";
import type { IconName } from "../icons/names";
import { type ThemeColors, useColors } from "../look";
import { usePressScale } from "../motion/use-press-scale";
import type { NativeProps } from "../native-props";
import { LINE_SHADOW, RAISED_SHADOW } from "../shadows";
import { Icon } from "./Icon";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "tertiary"
  | "soft"
  | "destructive"
  | "quietDestructive";
export type ButtonSize = "sm" | "md" | "xl";

export type ButtonProps = Omit<
  NativeProps<ComponentProps<typeof Pressable>>,
  "children" | "style"
> & {
  /** The label. */
  children: string;
  /** primary (blue, the next step, one per view), secondary (white, gray line), tertiary (blue, no fill), soft (blue on pale blue: leads to the next step), destructive (red), quietDestructive (red words, no fill). */
  variant?: ButtonVariant;
  /** sm 36, md 40, xl 48. */
  size?: ButtonSize;
  /** Icon before the label. */
  icon?: IconName;
  /** A spinner in the icon's place; a press does nothing. */
  loading?: boolean;
  /** The label while it works ("Closing"). */
  loadingLabel?: string;
  /** Layout only (margin, flex). */
  style?: StyleProp<ViewStyle>;
};

type Look = { box: string; rest: string; pressed: string; text: string };

const LOOKS: Record<ButtonVariant, Look> = {
  primary: {
    box: "border-transparent",
    rest: "bg-action-primary",
    pressed: "bg-action-primary-hover",
    text: "font-[600] text-text-on-action",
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
  soft: {
    box: "border-transparent",
    rest: "bg-status-info-bg",
    pressed: "bg-bg-brand-subtle",
    text: "font-[600] text-text-link",
  },
  destructive: {
    box: "border-transparent",
    rest: "bg-action-destructive",
    pressed: "bg-action-destructive-pressed",
    text: "font-[600] text-text-on-action",
  },
  quietDestructive: {
    box: "border-transparent",
    rest: "bg-transparent",
    pressed: "bg-status-danger-bg",
    text: "font-[600] text-status-danger",
  },
};

/** The main button while it is off: gray, as a faded blue still looks like the next step. */
const OFF: Look = {
  box: "border-transparent",
  rest: "bg-border-default",
  pressed: "bg-border-default",
  text: "font-[600] text-text-tertiary",
};

/** The secondary button on a card that is white already. */
const ON_WHITE: Look = {
  box: "border-transparent",
  rest: "bg-bg-selected",
  pressed: "bg-border-default",
  text: "font-[600] text-text-primary",
};

/** The icon's and the spinner's, which take no class. */
const iconColor = ({ text, status }: ThemeColors, variant: ButtonVariant): string =>
  ({
    primary: text.onAction,
    secondary: text.secondary,
    tertiary: text.link,
    soft: text.link,
    destructive: text.onAction,
    quietDestructive: status.danger,
  })[variant];

const SHADOWS: Partial<Record<ButtonVariant, ViewStyle>> = {
  primary: RAISED_SHADOW,
  secondary: LINE_SHADOW,
};

const SIZES: Record<ButtonSize, { box: string; text: string; icon: number }> = {
  sm: { box: "min-h-9 px-3.5", text: "text-label", icon: 16 },
  md: { box: "min-h-10 px-4", text: "text-label", icon: 20 },
  xl: { box: "min-h-12 px-5", text: "text-body", icon: 20 },
};

const FADES: Record<ButtonVariant, string> = {
  primary: "opacity-100",
  secondary: "opacity-45",
  tertiary: "opacity-45",
  soft: "opacity-45",
  destructive: "opacity-50",
  quietDestructive: "opacity-50",
};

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
  loadingLabel,
  disabled,
  onPressIn,
  onPressOut,
  ...props
}: ButtonProps) {
  const press = usePressScale();
  // The Servlex look has no lines around its buttons: gray, on a card and on the page.
  const isOnGray = useNewGroups();
  const isQuiet = (useOnWhiteCard() || isOnGray) && variant === "secondary";
  // Both given: it works, and that is what to show.
  const isDisabled = Boolean(disabled) && !loading;
  const isOff = isDisabled && variant === "primary";
  const colors = useColors();
  const color = isOff ? colors.text.tertiary : iconColor(colors, variant);
  const look = isOff ? OFF : isQuiet ? ON_WHITE : LOOKS[variant];
  const shape = SIZES[size];
  const blocked = Boolean(disabled) || loading;
  return (
    <Pressable
      role="button"
      {...props}
      disabled={blocked}
      aria-disabled={blocked}
      aria-busy={loading}
      {...(loading && loadingLabel ? { "aria-label": loadingLabel } : {})}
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
            className={`flex-row items-center justify-center gap-2 rounded-full border py-1 ${look.box} ${pressed ? look.pressed : look.rest} ${shape.box} ${isDisabled ? FADES[variant] : "opacity-100"}`}
            style={isOff || isQuiet ? undefined : SHADOWS[variant]}
          >
            <Start icon={icon} size={shape.icon} loading={loading} color={color} />
            <Text className={`shrink text-center font-sans ${shape.text} ${look.text}`}>
              {loading ? (loadingLabel ?? children) : children}
            </Text>
          </View>
        </Animated.View>
      )}
    </Pressable>
  );
}
