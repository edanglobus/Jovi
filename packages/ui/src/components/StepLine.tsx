// Phone StepLine (design/v4/servlex-look, a job's page): the job's steps as the logo's line. Passed
// steps are a thick line with their time, the next one is its dot.

import type { StepColor } from "@jovi/shared";
import { Text, View } from "react-native";
import { useColors } from "../look";
import { useRoomy } from "../use-roomy";

export type LineStep = {
  label: string;
  color: StepColor;
  /** When it was passed: "11:08 AM". */
  time?: string | undefined;
};

export type StepLineProps = {
  /** All a screen reader hears: "On the way since 11:08 AM. Next: Arrived". */
  label: string;
  steps: readonly LineStep[];
  /** How many are passed. */
  passed: number;
};

type Place = "passed" | "next" | "ahead";

function placeOf(index: number, passed: number): Place {
  if (index < passed) return "passed";
  return index === passed ? "next" : "ahead";
}

function Step({
  step: { label, color, time },
  place,
  roomy,
}: {
  step: LineStep;
  place: Place;
  roomy: boolean;
}) {
  const { step, bg } = useColors();
  const isNext = place === "next";
  return (
    <View className={roomy ? "flex-1 gap-2.5" : "flex-row flex-wrap items-center gap-x-3"}>
      <View
        className={`h-3 rounded-full ${isNext || !roomy ? "w-3" : "w-full"}`}
        style={{ backgroundColor: place === "ahead" ? bg.selected : step[color] }}
      />
      <View className={roomy ? "" : "min-w-0 shrink grow flex-row flex-wrap gap-x-3"}>
        <Text
          className={`font-sans text-caption ${isNext ? "font-[600]" : "font-[500] text-text-tertiary"}`}
          style={isNext ? { color: step[`${color}Text`] } : undefined}
        >
          {label}
        </Text>
        {/* Keeps its line, so the card does not grow when a time comes. */}
        <Text className="font-sans text-label font-[600] tabular-nums text-text-primary">
          {(place === "passed" && time) || " "}
        </Text>
      </View>
    </View>
  );
}

export function StepLine({ label, steps, passed }: StepLineProps) {
  const roomy = useRoomy();
  return (
    <View
      accessible
      aria-label={label}
      className={`rounded-sheet bg-bg-card px-4 ${roomy ? "flex-row gap-1.5 pt-4 pb-3" : "flex-col gap-2 py-3"}`}
    >
      {steps.map((step, index) => (
        <Step key={step.label} step={step} place={placeOf(index, passed)} roomy={roomy} />
      ))}
    </View>
  );
}
