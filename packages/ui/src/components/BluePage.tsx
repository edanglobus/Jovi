// Phone BluePage (design/v4/servlex-look 9-tech, "Job closed"): the whole page in blue, the logo's line
// drawn to its end, what is yours, and one button. Only for a closed job (the design's rule).
import { ScrollView, Text, View } from "react-native";
import { useAnnounce } from "../use-announce";
import { DayBlue } from "./DayBlue";
import { LogoLine } from "./LogoLine";
import { DimmingPressable } from "./PressArea";

export type BluePageProps = {
  title: string;
  /** Goes on from the title: "is yours. The job is closed." */
  line: string;
  /** Smaller, under it: who gives whom, or that it waits for signal. A change is read aloud. */
  notes?: readonly string[];
  /** Under it all, in one light card: the cash with them, and whose it is. */
  rows?: readonly { label: string; value: string }[];
  action: { label: string; onPress: () => void };
  insets: { top: number; bottom: number };
};

const LOGO = 112;
const END = 16;

export function BluePage({ title, line, notes = [], rows = [], action, insets }: BluePageProps) {
  useAnnounce(
    [title, line, ...notes, ...rows.map(({ label, value }) => `${label}, ${value}`)].join(". "),
  );
  return (
    <View className="flex-1 bg-day-middle">
      <DayBlue />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top }}
      >
        <View className="flex-1 items-center justify-center gap-7 px-8 py-8">
          <LogoLine done={1} all={1} size={LOGO} />
          <View aria-live="polite" className="items-center gap-1">
            <Text
              role="heading"
              className="text-center font-sans text-display font-[700] text-day-text"
            >
              {title}
            </Text>
            <Text className="text-center font-sans text-body text-day-text">{line}</Text>
            {notes.map((note) => (
              <Text key={note} className="pt-2 text-center font-sans text-body-small text-day-soft">
                {note}
              </Text>
            ))}
          </View>
          {rows.length > 0 ? <Rows rows={rows} /> : null}
        </View>
      </ScrollView>
      <View className="px-4 pt-3" style={{ paddingBottom: insets.bottom + END }}>
        <DimmingPressable
          role="button"
          onPress={action.onPress}
          className="min-h-13 items-center justify-center rounded-full bg-day-action px-5 py-3"
        >
          <Text className="font-sans text-body font-[600] text-day-action-text">
            {action.label}
          </Text>
        </DimmingPressable>
      </View>
    </View>
  );
}

function Rows({ rows }: { rows: NonNullable<BluePageProps["rows"]> }) {
  return (
    <View className="self-stretch rounded-sheet border border-day-track bg-day-track/40 px-4">
      {rows.map(({ label, value }, index) => (
        <View
          key={label}
          accessible
          className={`flex-row items-center justify-between gap-3 py-3 ${index > 0 ? "border-t border-day-track" : ""}`}
        >
          <Text className="min-w-0 shrink font-sans text-body-small text-day-soft">{label}</Text>
          <Text className="font-sans text-body font-[600] tabular-nums text-day-text">{value}</Text>
        </View>
      ))}
    </View>
  );
}
