// Phone AskCard (B959, design/v4/servlex-look, picture 19): what the page waits for, and the two answers to it. The
// likely one is the page's solid button.
import { Text, View } from "react-native";
import { useRoomy } from "../use-roomy";
import { Button } from "./Button";

type Answer = { label: string; onPress: () => void; disabled?: boolean };

export type AskCardProps = {
  title: string;
  line?: string | undefined;
  /** None: who reads the page can't answer. */
  answers?: { main: Answer; second: Answer } | undefined;
};

export function AskCard({ title, line, answers }: AskCardProps) {
  // Large text: one under the other.
  const roomy = useRoomy();
  const room = roomy ? "min-w-0 flex-1" : "";
  return (
    <View className="gap-3 rounded-sheet bg-bg-card p-4">
      <View accessible>
        <Text className="font-sans text-body font-[600] text-text-primary">{title}</Text>
        {line ? (
          <Text className="font-sans text-body-small text-text-secondary">{line}</Text>
        ) : null}
      </View>
      {answers ? (
        <View className={`gap-2 ${roomy ? "flex-row" : ""}`}>
          <View className={room}>
            <Button size="md" disabled={answers.main.disabled} onPress={answers.main.onPress}>
              {answers.main.label}
            </Button>
          </View>
          <View className={room}>
            <Button
              size="md"
              variant="soft"
              disabled={answers.second.disabled}
              onPress={answers.second.onPress}
            >
              {answers.second.label}
            </Button>
          </View>
        </View>
      ) : null}
    </View>
  );
}
