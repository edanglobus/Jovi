// Phone TextLink (design/v4/login): blue words. The box is a real 44 high; the negative margins give
// the room back, so it fits on a label row or inside a field.
import type { ComponentProps } from "react";
import { Pressable, type StyleProp, Text, type ViewStyle } from "react-native";
import type { NativeProps } from "../native-props";

const TONES = {
  link: "text-text-link",
  danger: "text-status-danger",
  onBlue: "text-day-text",
};

export type TextLinkProps = Omit<
  NativeProps<ComponentProps<typeof Pressable>>,
  "children" | "style"
> & {
  /** The words. */
  children: string;
  /** `danger` is red: it takes something away. `onBlue` is white, for a page in the logo's blue. */
  tone?: keyof typeof TONES;
  /** Layout only (`alignSelf`). */
  style?: StyleProp<ViewStyle>;
};

export function TextLink({ children, tone = "link", ...props }: TextLinkProps) {
  return (
    <Pressable role="button" {...props} className="-mx-2 -my-3 min-h-11 justify-center px-2">
      {({ pressed }) => (
        <Text
          className={`font-sans text-label font-[500] ${TONES[tone]} ${pressed || props.disabled ? "opacity-50" : "opacity-100"}`}
        >
          {children}
        </Text>
      )}
    </Pressable>
  );
}
