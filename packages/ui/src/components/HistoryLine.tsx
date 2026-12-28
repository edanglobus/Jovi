// Phone HistoryLine (design/v4/servlex-look, a job's page, History): what happened, newest first, on one line whose
// dots have the colors of the steps.
import type { StepColor } from "@jovi/shared";
import { Text, View } from "react-native";
import { useColors } from "../look";

export type HistoryEvent = {
  key: string;
  /** "Dana arrived". */
  title: string;
  /** "1:04 PM", with its day when that is not today. */
  time: string;
  color: StepColor;
};

export type HistoryLineProps = { events: readonly HistoryEvent[] };

export function HistoryLine({ events }: HistoryLineProps) {
  const { step } = useColors();
  if (events.length === 0) return null;
  return (
    <View className="rounded-sheet bg-bg-card px-4 py-2">
      {events.map(({ key, title, time, color }, index) => (
        <View key={key} accessible className="min-h-11 flex-row gap-3">
          <View aria-hidden className="w-3 items-center">
            <View className={`h-4 w-0.5 ${index === 0 ? "bg-transparent" : "bg-bg-selected"}`} />
            <View className="size-3 rounded-full" style={{ backgroundColor: step[color] }} />
            <View
              className={`w-0.5 grow ${index === events.length - 1 ? "bg-transparent" : "bg-bg-selected"}`}
            />
          </View>
          <View className="min-w-0 flex-1 flex-row flex-wrap items-baseline gap-x-4 py-[11px]">
            <Text className="shrink font-sans text-body font-[500] text-text-primary">{title}</Text>
            <Text className="ms-auto font-sans text-body tabular-nums text-text-tertiary">
              {time}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}
