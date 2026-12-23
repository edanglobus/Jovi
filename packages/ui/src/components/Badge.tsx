// Phone Badge (Figma 287:36): a colored dot and plain text, no fill (Ledger: status only).
import { Text, View, type ViewProps } from "react-native";
import type { NativeProps } from "../native-props";

export type BadgeTone = "success" | "warning" | "error" | "info" | "neutral";

export type BadgeProps = Omit<NativeProps<ViewProps>, "children"> & {
  /** The status in words. */
  children: string;
  /** The status color of the dot; the text stays gray. */
  tone?: BadgeTone;
  /** A ring, not a full dot (On the way, B481). */
  hollow?: boolean | undefined;
};

const DOTS: Record<BadgeTone, string> = {
  success: "bg-status-success",
  warning: "bg-status-warning",
  error: "bg-status-danger",
  info: "bg-status-info",
  neutral: "bg-status-neutral",
};

const RINGS: Record<BadgeTone, string> = {
  success: "border-status-success",
  warning: "border-status-warning",
  error: "border-status-danger",
  info: "border-status-info",
  neutral: "border-status-neutral",
};

export function Badge({ children, tone = "neutral", hollow = false, ...props }: BadgeProps) {
  return (
    <View {...props} className="flex-row items-center gap-1.5">
      <View
        aria-hidden
        className={`size-1.5 rounded-full ${hollow ? `border-[1.5px] ${RINGS[tone]}` : DOTS[tone]}`}
      />
      <Text className="shrink font-sans text-caption text-text-secondary">{children}</Text>
    </View>
  );
}
