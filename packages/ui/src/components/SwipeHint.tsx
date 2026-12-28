// Phone SwipeHint (design/v4/servlex-look, 24-swiping): said once, under the first rows that can be swiped. The row over it
// opens and closes by itself (JobRow `isPeeking`), so the words only name what they saw.
import { Text, View } from "react-native";
import { useColors } from "../look";
import { Icon } from "./Icon";
import { TextLink } from "./TextLink";

export type SwipeHintProps = {
  /** "Swipe a job to call or change it" */
  words: string;
  /** "Got it" */
  done: { label: string; onPress: () => void };
};

export function SwipeHint({ words, done }: SwipeHintProps) {
  const { text } = useColors();
  return (
    <View className="min-h-11 flex-row items-center gap-2 rounded-card bg-bg-brand-selected px-4 py-2">
      <Icon name="chevron-back" size={16} color={text.link} />
      <Text className="min-w-0 shrink grow font-sans text-body-small text-text-primary">
        {words}
      </Text>
      <TextLink onPress={done.onPress}>{done.label}</TextLink>
    </View>
  );
}
