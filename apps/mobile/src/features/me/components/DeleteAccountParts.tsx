// Pieces of the delete screen (B324): what is erased or blocks, work not sent yet.
import { tokens } from "@jovi/shared";
import { Button, Icon, themed, useColors } from "@jovi/ui";
import { Text, View } from "react-native";
import { useIsNewLook } from "../../appearance";
import type { DeleteAccountView } from "../delete-account";

/** The soft card with a line each: a check for what will happen, a warning for what blocks. */
export function DeleteLines({ lines, isWarning }: { lines: string[]; isWarning: boolean }) {
  const isNewLook = useIsNewLook();
  const colors = useColors();
  const styles = useStyles();
  if (lines.length === 0) return null;
  return (
    <View style={[styles.card, isNewLook && styles.whiteCard]}>
      {lines.map((line) => (
        <View key={line} style={styles.line}>
          {/* In a View: next to a long line a bare icon shrinks. */}
          <View>
            <Icon
              name={isWarning ? "warning" : "check"}
              color={isWarning ? colors.status.warning : colors.text.tertiary}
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

const useStyles = themed((colors) => ({
  card: {
    gap: tokens.space[3],
    padding: tokens.space[4],
    borderRadius: tokens.radius.sheet,
    backgroundColor: colors.bg.page,
  },
  whiteCard: { backgroundColor: colors.bg.card },
  line: { flexDirection: "row", alignItems: "flex-start", gap: tokens.space[3] },
  text: { ...tokens.text.body, color: colors.text.secondary, flexShrink: 1 },
}));
