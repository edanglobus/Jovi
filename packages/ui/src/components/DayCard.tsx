// Phone DayCard (design/v4/servlex-look, Today): the one blue card. The logo is how much of the day is
// done, the words are the one thing that matters now. On Today, and on Money without the logo.
import { useRef } from "react";
import { Text, View } from "react-native";
import { useAnnounce } from "../use-announce";
import { useRoomy } from "../use-roomy";
import { DayBlue } from "./DayBlue";
import { LogoLine } from "./LogoLine";
import { DimmingPressable } from "./PressArea";

export type DayCardProps = {
  /** `label` is what a screen reader hears of the logo: "3 of 8 jobs done". */
  progress?: { label: string; done: number; all: number };
  title: string;
  line?: string | undefined;
  /** `spoken` when the word alone says too little: "Assign Nina Patel". */
  action?: { label: string; spoken?: string; onPress: () => void } | undefined;
};

const LOGO = 46;

export function DayCard({ progress, title, line, action }: DayCardProps) {
  const roomy = useRoomy();
  // The words it opens with are read with the page; only a change is said on its own.
  const opened = useRef(title);
  const hasChanged = useRef(false);
  if (title !== opened.current) hasChanged.current = true;
  useAnnounce(hasChanged.current ? [title, line].filter(Boolean).join(". ") : undefined);
  return (
    <View
      className={`min-h-19 overflow-hidden rounded-[20px] bg-day-middle px-3.5 py-3 ${roomy ? "flex-row items-center gap-3" : "flex-col items-start gap-3"}`}
    >
      <DayBlue />
      <View className={`flex-row items-center gap-3 ${roomy ? "min-w-0 flex-1" : ""}`}>
        {progress ? (
          <View accessible role="img" aria-label={progress.label}>
            <LogoLine done={progress.done} all={progress.all} size={LOGO} />
          </View>
        ) : null}
        {/* One stop for a screen reader; read again when the most urgent thing changes. */}
        <View accessible aria-live="polite" className="min-w-0 flex-1">
          <Text className="font-sans text-body font-[600] text-day-text">{title}</Text>
          {line ? <Text className="font-sans text-body-small text-day-soft">{line}</Text> : null}
        </View>
      </View>
      {action ? (
        <DimmingPressable
          role="button"
          aria-label={action.spoken}
          onPress={action.onPress}
          className="min-h-11 justify-center"
        >
          <View className="min-h-9 items-center justify-center rounded-full bg-day-action px-4 py-2">
            <Text className="font-sans text-label font-[600] text-day-action-text">
              {action.label}
            </Text>
          </View>
        </DimmingPressable>
      ) : null}
    </View>
  );
}
