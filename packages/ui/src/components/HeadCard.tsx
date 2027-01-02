// Phone HeadCard (design/v4/ux-review/phone-tech-job.png): the top of a page about one thing. How far
// it is, what it is, and the quick actions.

import { directionMark } from "@jovi/shared";
import type { ReactNode } from "react";
import { Animated, Pressable, Text, View } from "react-native";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import { usePressScale } from "../motion/use-press-scale";
import { useRoomy } from "../use-roomy";
import { Card } from "./Card";
import { Icon } from "./Icon";

export type HeadCardSteps = {
  /** All a screen reader hears of the steps, and all that shows with large text: "Step 2 of 4, On the way". */
  label: string;
  names: string[];
  /** Counted from 1: this many bars are filled. */
  current: number;
};

export type HeadCardAction = { label: string; icon: IconName; onPress: () => void };

export type HeadCardProps = {
  steps?: HeadCardSteps | undefined;
  title: string;
  /** Across from the title; under it when large text leaves no room (a Badge). */
  end?: ReactNode;
  /** The money the page is about, large, under the title ("$469.81"). */
  amount?: string | undefined;
  /** One line under the title. */
  line?: string;
  /** Where it is, over the actions: the street, then the city under it. */
  place?: { street: string; city?: string };
  actions?: HeadCardAction[];
};

const FILL = { flex: 1 } as const;

function Steps({ steps, roomy }: { steps: HeadCardSteps; roomy: boolean }) {
  const { label, names, current } = steps;
  return (
    <View accessible aria-label={label} className="gap-2">
      <View className="flex-row gap-1.5">
        {names.map((name, index) => (
          <View key={name} className="flex-1 gap-2">
            <View
              className={`h-1 rounded-full ${index < current ? "bg-text-primary" : "bg-border-default"}`}
            />
            {roomy ? <StepName name={name} isCurrent={index === current - 1} /> : null}
          </View>
        ))}
      </View>
      {/* Large text: four names would not stand under their own bars. */}
      {roomy ? null : <StepName name={label} isCurrent />}
    </View>
  );
}

function StepName({ name, isCurrent }: { name: string; isCurrent: boolean }) {
  return (
    <Text
      className={`font-sans text-caption ${isCurrent ? "text-text-primary" : "text-text-tertiary"}`}
    >
      {name}
    </Text>
  );
}

function Action({ label, icon, onPress, roomy }: HeadCardAction & { roomy: boolean }) {
  const colors = useColors();
  const press = usePressScale();
  return (
    <Pressable
      role="button"
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      className={roomy ? "flex-1" : "flex-none"}
    >
      {({ pressed }) => (
        <Animated.View style={[FILL, press.style]}>
          <View
            className={`grow items-center justify-center rounded-card ${roomy ? "min-h-17 flex-col gap-1 px-1 py-2" : "min-h-11 flex-row gap-2 px-3 py-2"} ${pressed ? "bg-bg-selected" : "bg-bg-brand-selected"}`}
          >
            <View aria-hidden>
              <Icon name={icon} color={colors.text.link} />
            </View>
            <Text className="shrink text-center font-sans text-label font-[500] text-text-link">
              {label}
            </Text>
          </View>
        </Animated.View>
      )}
    </Pressable>
  );
}

/** Directions, Call, Text: a row of big ones for the thumb, under what they are about. */
export function QuickActions({ actions }: { actions: HeadCardAction[] }) {
  const roomy = useRoomy();
  if (actions.length === 0) return null;
  return (
    <View className={`gap-2 ${roomy ? "flex-row" : "flex-col"}`}>
      {actions.map((action) => (
        <Action key={action.label} {...action} roomy={roomy} />
      ))}
    </View>
  );
}

export function HeadCard({ steps, title, end, amount, line, place, actions = [] }: HeadCardProps) {
  const roomy = useRoomy();
  return (
    <Card>
      <View className="gap-4">
        {steps ? <Steps steps={steps} roomy={roomy} /> : null}
        <View className="gap-0.5">
          <View className="flex-row flex-wrap items-center justify-between gap-x-3">
            <Text
              role="heading"
              className={`shrink font-sans text-text-primary ${amount ? "text-title" : "text-heading-2"}`}
            >
              {title}
            </Text>
            {end}
          </View>
          {amount ? (
            <Text className="py-1 font-sans text-display font-[600] tabular-nums text-text-primary">
              {amount}
            </Text>
          ) : null}
          {line ? <Text className="font-sans text-body text-text-tertiary">{line}</Text> : null}
        </View>
        {place ? (
          // One stop for a screen reader: the whole address.
          <View accessible>
            <Text className="font-sans text-title text-text-primary">
              {`${directionMark(place.street)}${place.street}`}
            </Text>
            {place.city ? (
              <Text className="font-sans text-body text-text-tertiary">{place.city}</Text>
            ) : null}
          </View>
        ) : null}
        <QuickActions actions={actions} />
      </View>
    </Card>
  );
}
