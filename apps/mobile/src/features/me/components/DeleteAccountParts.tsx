// Pieces of the delete screen (B324): what is erased or blocks, work not sent yet.
import { tokens } from "@jovi/shared";
import { Button, Icon } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import type { DeleteAccountView } from "../delete-account";

/** The soft card with a line each: a check for what will happen, a warning for what blocks. */
export function DeleteLines({ lines, isWarning }: { lines: string[]; isWarning: boolean }) {
  if (lines.length === 0) return null;
  return (
    <View style={styles.card}>
      {lines.map((line) => (
        <View key={line} style={styles.line}>
          {/* In a View: next to a long line a bare icon shrinks. */}
          <View>
            <Icon
              name={isWarning ? "warning" : "check"}
              color={isWarning ? status.warning : text.tertiary}
            />
          </View>
          <Text style={styles.text}>{line}</Text>
        </View>
      ))}
    </View>
  );
}

export function UnsentWork({
  unsent: { lines, keep, drop },
  onKeep,
  onDrop,
}: {
  unsent: NonNullable<DeleteAccountView["unsent"]>;
  onKeep: () => void;
  onDrop: () => void;
}) {
  return (
    <>
      <DeleteLines lines={lines} isWarning />
      <Button onPress={onKeep}>{keep}</Button>
      <Button variant="destructive" onPress={onDrop}>
        {drop}
      </Button>
    </>
  );
}

const { bg, status, text } = tokens.color.semantic;

const styles = StyleSheet.create({
  card: {
    gap: tokens.space[3],
    padding: tokens.space[4],
    borderRadius: tokens.radius.sheet,
    backgroundColor: bg.page,
  },
  line: { flexDirection: "row", alignItems: "flex-start", gap: tokens.space[3] },
  text: { ...tokens.text.body, color: text.secondary, flexShrink: 1 },
});
