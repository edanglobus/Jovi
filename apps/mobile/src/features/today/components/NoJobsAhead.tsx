// Nothing left to do today, until midnight (B899, design/v4/servlex-look/4-day-that-feels-alive.webp): the one
// place on Today where the mascot stands. Silent, so the words say it all.
import { themed, useRoomy } from "@jovi/ui";
import { Text, View } from "react-native";
import { t } from "../../../i18n";
import { Mascot } from "../../brand";

const MASCOT = 104;

export function NoJobsAhead({
  name,
  line,
  hasMascot,
}: {
  name: string | null;
  line: string;
  /** False when another card shows him: never two on a page. */
  hasMascot: boolean;
}) {
  const styles = useStyles();
  const roomy = useRoomy();
  return (
    <View style={roomy ? styles.row : styles.column}>
      <View accessible style={roomy ? styles.words : undefined}>
        <Text style={styles.title}>{name ? t("day.quietName", { name }) : t("day.quiet")}</Text>
        <Text style={styles.line}>{line}</Text>
      </View>
      {hasMascot ? <Mascot pose="thumbs-up" size={MASCOT} /> : null}
    </View>
  );
}

const useStyles = themed((colors) => ({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 4 },
  column: { gap: 12, paddingHorizontal: 4 },
  words: { flex: 1 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: "700", color: colors.text.primary },
  line: { fontSize: 16, lineHeight: 22, color: colors.text.secondary },
}));
