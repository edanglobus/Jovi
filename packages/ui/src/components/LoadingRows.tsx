// Phone LoadingRows (B821): the shape of a GroupCard's ListRows while they load. Solid and even, where
// OutlineRows fade out for a list with nothing in it. Silent: the card around it says what loads.
import { View } from "react-native";

/** How long the two lines of each row are. */
const ROWS = [
  { top: "60%", bottom: "76%" },
  { top: "68%", bottom: "56%" },
  { top: "50%", bottom: "64%" },
  { top: "62%", bottom: "46%" },
] as const;

export type LoadingRowsProps = {
  /** 1 to 4. */
  rows?: number;
  /** What each row starts or ends with. */
  shape?: "button" | "avatar";
};

export function LoadingRows({ rows = 2, shape = "button" }: LoadingRowsProps) {
  return (
    <View aria-hidden>
      {ROWS.slice(0, rows).map(({ top, bottom }, index) => (
        <View
          key={top}
          className={`h-16 flex-row items-center gap-3 px-4 ${index > 0 ? "border-t border-border-default" : "border-t-0"}`}
        >
          {shape === "avatar" ? <View className="size-10 rounded-full bg-bg-selected" /> : null}
          <View className="flex-1 gap-2">
            <View className="h-3 rounded-full bg-bg-selected" style={{ width: top }} />
            <View className="h-2.5 rounded-full bg-bg-selected" style={{ width: bottom }} />
          </View>
          {shape === "button" ? <View className="h-9 w-18 rounded-full bg-bg-selected" /> : null}
        </View>
      ))}
    </View>
  );
}
