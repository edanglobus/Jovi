// Phone PictureChoices (design/v4/backgrounds/phone-appearance.png), the web's twin: one pick from small
// pictures, three on a line, with the name under each. There is always a pick, so a tap never clears it.
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useColors } from "../look";
import type { Choice } from "./ChoiceChips";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";

export type PictureChoice<T extends string> = Choice<T> & {
  /** Fills its frame, which cuts the corners. Silent. */
  picture: ReactNode;
};

export type PictureGroup<T extends string> = {
  title: string;
  choices: readonly PictureChoice<T>[];
};

export type PictureChoicesProps<T extends string> = {
  /** Read aloud: the words over the card say it to the eye. */
  label: string;
  picked: T;
  onPick: (value: T) => void;
} & (
  | { choices: readonly PictureChoice<T>[]; groups?: undefined }
  /** Many choices: still one pick, each part under its title. */
  | { groups: readonly PictureGroup<T>[]; choices?: undefined }
);

/** A picture's shape, and its widest on a tablet. */
const SHAPE = 98 / 122;
const MAX_WIDTH = 160;

export function PictureChoices<T extends string>({
  label,
  choices,
  groups,
  ...pick
}: PictureChoicesProps<T>) {
  return (
    <View role="radiogroup" aria-label={label} className="gap-6">
      {groups ? (
        groups.map((group) => (
          <View key={group.title} className="gap-3">
            <Text role="heading" className="px-1 font-sans text-body font-[600] text-text-primary">
              {group.title}
            </Text>
            <Pictures choices={group.choices} {...pick} />
          </View>
        ))
      ) : (
        <Pictures choices={choices} {...pick} />
      )}
    </View>
  );
}

function Pictures<T extends string>({
  choices,
  picked,
  onPick,
}: {
  choices: readonly PictureChoice<T>[];
  picked: T;
  onPick: (value: T) => void;
}) {
  const colors = useColors();
  return (
    <View className="flex-row flex-wrap gap-y-5">
      {choices.map((choice) => {
        const on = choice.value === picked;
        return (
          <DimmingPressable
            key={choice.value}
            role="radio"
            aria-label={choice.label}
            aria-checked={on}
            onPress={() => onPick(choice.value)}
            className="w-1/3 gap-2.5"
            style={{ maxWidth: MAX_WIDTH }}
          >
            <View
              aria-hidden
              className={`mx-1 rounded-[20px] border-2 p-0.5 ${on ? "border-fg-brand" : "border-transparent"}`}
            >
              <View
                className="overflow-hidden rounded-[16px] border border-border-strong"
                style={{ aspectRatio: SHAPE }}
              >
                {choice.picture}
              </View>
            </View>
            <View className="flex-row items-center justify-center gap-1">
              {on ? <Icon name="circle-check" size={18} color={colors.fg.brand} /> : null}
              <Text
                className={`shrink text-center font-sans text-body-small ${on ? "font-[600] text-text-primary" : "text-text-secondary"}`}
              >
                {choice.label}
              </Text>
            </View>
          </DimmingPressable>
        );
      })}
    </View>
  );
}
