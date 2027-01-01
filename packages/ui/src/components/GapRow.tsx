// Phone GapRow (design/v4/servlex-look, My schedule): the free time between two JobRows of a StepGroup, in a low gray row.
import { Text, View } from "react-native";

export function GapRow({ text }: { text: string }) {
  return (
    <View className="bg-bg-page px-4 py-1.5">
      <Text className="font-sans text-body-small text-text-secondary">{text}</Text>
    </View>
  );
}
