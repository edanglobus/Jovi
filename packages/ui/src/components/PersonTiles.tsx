// Phone PersonTiles (B1000, design/v4/servlex-look, picture 69): who can go, each with a word on their time, in one
// line that moves sideways. Several can be picked.
import { ScrollView, Text, View } from "react-native";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import { Avatar } from "./Avatar";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";

export type PersonTile = {
  id: string;
  title: string;
  /** "Free now", "On a job now". */
  line: string;
  /** In place of the letters of `title`: everyone, or nobody yet. */
  icon?: IconName;
  /** Green: they can go. */
  isFree: boolean;
  picked: boolean;
};

export type PersonTilesProps = {
  label: string;
  /** Across from the label, or under it when there is no room. */
  hint?: string | undefined;
  tiles: readonly PersonTile[];
  onPick: (id: string) => void;
};

/** The page's own side room, as ChoiceChips gives it back. */
const LINE = { paddingHorizontal: 16, gap: 8 } as const;

export function PersonTiles({ label, hint, tiles, onPick }: PersonTilesProps) {
  return (
    <View role="group" aria-label={label} className="gap-1.5">
      <View className="flex-row flex-wrap items-baseline justify-between gap-x-3 px-1">
        <Text
          role="heading"
          className="shrink font-sans text-title leading-[24px] text-text-primary"
        >
          {label}
        </Text>
        {hint ? <Text className="font-sans text-body-small text-text-tertiary">{hint}</Text> : null}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        className="-mx-4"
        contentContainerStyle={LINE}
      >
        {tiles.map((tile) => (
          <Tile key={tile.id} {...tile} onPress={() => onPick(tile.id)} />
        ))}
      </ScrollView>
    </View>
  );
}

function Tile({
  title,
  line,
  icon,
  isFree,
  picked,
  onPress,
}: PersonTile & { onPress: () => void }) {
  const { text } = useColors();
  return (
    <DimmingPressable
      role="checkbox"
      aria-checked={picked}
      aria-label={`${title}, ${line}`}
      onPress={onPress}
      className={`w-28 items-center gap-1 rounded-sheet border-2 px-1.5 py-2.5 ${picked ? "border-fg-brand bg-bg-brand-subtle" : "border-transparent bg-bg-card"}`}
    >
      <View aria-hidden>
        {icon ? (
          <View
            className={`size-10 items-center justify-center rounded-full ${picked ? "bg-action-primary" : "bg-bg-selected"}`}
          >
            <Icon name={icon} size={20} color={picked ? text.onAction : text.secondary} />
          </View>
        ) : (
          <Avatar name={title} size="lg" />
        )}
      </View>
      <Text
        numberOfLines={1}
        className="text-center font-sans text-label font-[600] text-text-primary"
      >
        {title}
      </Text>
      <Text
        numberOfLines={2}
        className={`text-center font-sans text-caption ${isFree ? "text-status-success" : "text-text-tertiary"}`}
      >
        {line}
      </Text>
    </DimmingPressable>
  );
}
