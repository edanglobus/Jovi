// Phone ActionTiles (design/v4/servlex-look, a job's page): Directions, Call, Message and Photos, big
// ones for the thumb, on the page's color. HeadCard's QuickActions are the same inside a card.
import { Text, View } from "react-native";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import { useRoomy } from "../use-roomy";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";

export type ActionTile = { label: string; icon: IconName; onPress: () => void };
export type ActionTilesProps = { actions: readonly ActionTile[] };

export function ActionTiles({ actions }: ActionTilesProps) {
  const { text } = useColors();
  const roomy = useRoomy();
  if (actions.length === 0) return null;
  return (
    <View className="flex-row flex-wrap gap-2">
      {actions.map(({ label, icon, onPress }) => (
        <DimmingPressable
          key={label}
          role="button"
          onPress={onPress}
          className={`min-h-15.5 grow items-center justify-center gap-1 rounded-sheet bg-bg-card px-1 py-2 ${roomy ? "basis-0" : "basis-[45%]"}`}
        >
          <View aria-hidden>
            <Icon name={icon} size={21} color={text.link} />
          </View>
          <Text className="text-center font-sans text-caption text-text-link">{label}</Text>
        </DimmingPressable>
      ))}
    </View>
  );
}
