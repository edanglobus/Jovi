// Phone StepTiles (design/v4/servlex-look, the owner's Today): how many jobs stand at each step. A press
// shows only those jobs, a second press shows all again. At 0 the circle and the number are light.

import type { StepColor } from "@jovi/shared";
import { Text, View } from "react-native";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import { useRoomy } from "../use-roomy";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";

export type StepTile = {
  id: string;
  label: string;
  count: number;
  /** Read aloud: "Needs a tech, 2 jobs". */
  spoken: string;
  icon: IconName;
  color: StepColor;
  /** Only its jobs show now. */
  on?: boolean;
};

export type StepTilesProps = {
  /** What the tiles do, for screen readers: "Show only". */
  label: string;
  tiles: readonly StepTile[];
  onPress: (id: string) => void;
};

const NONE = 0.35;

export function StepTiles({ label, tiles, onPress }: StepTilesProps) {
  const { step } = useColors();
  const roomy = useRoomy();
  return (
    <View role="group" aria-label={label} className="flex-row flex-wrap gap-2">
      {tiles.map(({ id, count, spoken, icon, color, on = false, ...tile }) => (
        <DimmingPressable
          key={id}
          role="button"
          aria-label={spoken}
          aria-pressed={on}
          onPress={() => onPress(id)}
          className={`min-h-14 grow items-center justify-center gap-0.5 rounded-sheet border-2 bg-bg-card px-0.5 py-1.5 ${roomy ? "basis-0" : "basis-[45%]"}`}
          style={{ borderColor: on ? step[color] : "transparent" }}
        >
          <View className="flex-row items-center gap-1.5">
            <View
              aria-hidden
              className="size-5.5 items-center justify-center rounded-full"
              style={{ backgroundColor: step[color], opacity: count === 0 ? NONE : 1 }}
            >
              <Icon name={icon} size={13} color={step.on} />
            </View>
            <Text
              className={`font-sans text-title leading-[22px] tabular-nums ${count === 0 ? "text-text-tertiary" : "text-text-primary"}`}
            >
              {count}
            </Text>
          </View>
          <Text
            numberOfLines={roomy ? 1 : undefined}
            className="text-center font-sans text-caption tracking-[-0.02em] text-text-secondary"
          >
            {tile.label}
          </Text>
        </DimmingPressable>
      ))}
    </View>
  );
}
