// The shape of Today in the Servlex look while it loads (design/v4/servlex-look): the blue card, the four tiles, the
// numbers and the jobs each have their place from the start. Silent: the page around it says what loads.
import { View } from "react-native";
import { DayBlue } from "./DayBlue";
import { LoadingRows } from "./LoadingRows";

const TILES = ["a", "b", "c", "d"] as const;
const NUMBERS = ["a", "b", "c"] as const;
const BAR = "rounded-full bg-bg-selected";

/** In the place of a DayCard. */
export function DayCardShape() {
  return (
    <View
      aria-hidden
      className="min-h-19 flex-row items-center gap-3 overflow-hidden rounded-[20px] bg-day-middle px-3.5 py-3"
    >
      <DayBlue />
      <View className="size-11.5 rounded-full bg-day-text opacity-20" />
      <View className="flex-1 gap-2.5">
        <View className="h-3 w-3/5 rounded-full bg-day-text opacity-20" />
        <View className="h-2.5 w-2/5 rounded-full bg-day-text opacity-20" />
      </View>
    </View>
  );
}

/** In the place of StepTiles, DayNumbers and two StepGroups. */
export function DayShape() {
  return (
    <View aria-hidden className="gap-3">
      <View className="flex-row gap-2">
        {TILES.map((id) => (
          <View
            key={id}
            className="min-h-14 flex-1 items-center justify-center gap-2 rounded-sheet bg-bg-card"
          >
            <View className={`h-4 w-8 ${BAR}`} />
            <View className={`h-2.5 w-3/5 ${BAR}`} />
          </View>
        ))}
      </View>
      <View className="min-h-15 flex-row items-center rounded-sheet bg-bg-card">
        {NUMBERS.map((id) => (
          <View key={id} className="flex-1 gap-2 px-3.5">
            <View className={`h-2.5 w-3/5 ${BAR}`} />
            <View className={`h-3 w-4/5 ${BAR}`} />
          </View>
        ))}
      </View>
      <GroupShape rows={2} />
      <GroupShape rows={4} />
    </View>
  );
}

function GroupShape({ rows }: { rows: number }) {
  return (
    <View className="gap-2 pt-1">
      <View className={`ms-1 h-3.5 w-24 ${BAR}`} />
      <View className="overflow-hidden rounded-sheet bg-bg-card">
        <LoadingRows rows={rows} />
      </View>
    </View>
  );
}
