// Phone ActionTiles (design/v4/servlex-look, a job's page): Directions, Call, Message and Photos, big
// ones for the thumb, on the page's color. HeadCard's QuickActions are the same inside a card.
import { Text, View } from "react-native";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import { useRoomy } from "../use-roomy";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";

export type ActionTile = {
  label: string;
  /** Said for a label that is short for something. */
  spoken?: string | undefined;
  icon: IconName;
  /** Red: it ends something. */
  isDanger?: boolean;
  disabled?: boolean;
  onPress: () => void;
};
export type ActionTilesProps = { actions: readonly ActionTile[] };

export function ActionTiles({ actions }: ActionTilesProps) {
  const { text, status } = useColors();
  const roomy = useRoomy();
  if (actions.length === 0) return null;
  return (
    <View className="flex-row flex-wrap gap-2">
      {actions.map(({ label, spoken, icon, isDanger, disabled = false, onPress }) => (
        <DimmingPressable
          key={label}
          role="button"
          aria-label={spoken}
          aria-disabled={disabled}
          disabled={disabled}
          onPress={onPress}
          className={`min-h-15.5 grow items-center justify-center gap-1 rounded-sheet bg-bg-card px-1 py-2 ${roomy ? "basis-0" : "basis-[45%]"} ${disabled ? "opacity-45" : ""}`}
        >
          <View aria-hidden>
            <Icon name={icon} size={21} color={isDanger ? status.danger : text.link} />
          </View>
          <Text
            className={`text-center font-sans text-caption ${isDanger ? "text-status-danger" : "text-text-link"}`}
          >
            {label}
          </Text>
        </DimmingPressable>
      ))}
    </View>
  );
}
