// Phone Badge (Figma 287:36): a colored dot and plain text, no fill (Ledger: status only).
import { Text, View, type ViewProps } from "react-native";
import type { NativeProps } from "../native-props";

export type BadgeTone = "success" | "warning" | "error" | "info" | "neutral";

export type BadgeProps = Omit<NativeProps<ViewProps>, "children"> & {
  /** The status in words. */
  children: string;
  /** The status color of the dot; the text stays gray. */
  tone?: BadgeTone;
};

const DOTS: Record<BadgeTone, string> = {
  success: "bg-status-success",
  warning: "bg-status-warning",
  error: "bg-status-danger",
  info: "bg-status-info",
  neutral: "bg-status-neutral",
};

export function Badge({ children, tone = "neutral", ...props }: BadgeProps) {
  return (
    <View {...props} className="flex-row items-center gap-1.5">
      <View aria-hidden className={`size-1.5 rounded-full ${DOTS[tone]}`} />
      <Text className="shrink font-sans text-caption text-text-secondary">{children}</Text>
    </View>
  );
}
