import { colors, space, typography } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../i18n";

// Placeholder home. Real screens come from Figma section "04 Owner today & dispatch".
export default function HomeScreen() {
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>{t("app.name")}</Text>
      <Text style={styles.subtitle}>{t("app.tagline")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    backgroundColor: colors.background,
  },
  title: { fontSize: 32, fontWeight: "600", color: colors.ink },
  subtitle: { fontSize: typography.minSize + 4, color: colors.inkMuted },
});
