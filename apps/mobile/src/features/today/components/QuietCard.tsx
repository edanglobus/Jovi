// Nothing left to do today, until midnight (B958, design/v4/servlex-look): a small card with what comes next, and the
// one place on Today where the mascot stands. Silent, so the words say it all.
import { space, themed, useRoomy } from "@jovi/ui";
import { Text, View } from "react-native";
import { Mascot } from "../../brand";

const MASCOT = 72;

export function QuietCard({ title, line }: { title: string; line: string }) {
  const styles = useStyles();
  const roomy = useRoomy();
  return (
    <View style={[styles.card, roomy ? styles.row : null]}>
      <Mascot pose="wave" size={MASCOT} />
      <View accessible style={roomy ? styles.words : undefined}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.line}>{line}</Text>
      </View>
    </View>
  );
}

const useStyles = themed((colors) => ({
  card: {
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: 16,
    backgroundColor: colors.bg.card,
  },
  row: { flexDirection: "row", alignItems: "center" },
  words: { flex: 1 },
  title: { fontSize: 16, lineHeight: 22, fontWeight: "600", color: colors.text.primary },
  line: { fontSize: 14, lineHeight: 19, color: colors.text.secondary },
}));
