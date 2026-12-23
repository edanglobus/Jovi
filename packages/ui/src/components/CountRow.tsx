// Phone CountRow: a thing with how many of it (a part of Close the job), less and more at the end and
// Remove under its words. The twin of the web drawer's part line.
import { Text, View } from "react-native";
import { IconButton } from "./IconButton";
import { TextLink } from "./TextLink";

export type CountRowProps = {
  title: string;
  line: string;
  count: number;
  onLess: () => void;
  onMore: () => void;
  onRemove: () => void;
  /** Remove in sight, and the full words for a screen reader ("One less: Key blank"). */
  words: { remove: string; less: string; more: string; removeNamed: string };
};

const START = { alignSelf: "flex-start" } as const;

export function CountRow({ title, line, count, onLess, onMore, onRemove, words }: CountRowProps) {
  return (
    <View className="flex-row flex-wrap items-center gap-3">
      <View className="min-w-0 shrink grow basis-32 gap-1">
        <Text className="font-sans text-body font-[500] text-text-primary">{title}</Text>
        <Text className="font-sans text-body-small text-text-tertiary">{line}</Text>
        <TextLink tone="danger" style={START} aria-label={words.removeNamed} onPress={onRemove}>
          {words.remove}
        </TextLink>
      </View>
      <IconButton icon="minus" size={44} accessibilityLabel={words.less} onPress={onLess} />
      <Text className="min-w-6 text-center font-sans text-body font-[500] tabular-nums text-text-primary">
        {count}
      </Text>
      <IconButton icon="plus" size={44} accessibilityLabel={words.more} onPress={onMore} />
    </View>
  );
}
