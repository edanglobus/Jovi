// "Your data" under the login rows (B324, design v0-release/phone-delete-account): download, delete.
import { colors, FormNote, Icon, radius, space, TextLink, textStyles } from "@jovi/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { useMyData } from "../hooks/use-my-data";
import { yourDataRows } from "../my-data";

export function YourDataCard({ onDelete }: { onDelete: () => void }) {
  const { view, download, tryAgain } = useMyData();
  const isBusy = view.state === "busy";
  const press = { download: () => void download(), delete: onDelete };
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.title}>
        {t("me.data.title")}
      </Text>
      <View style={styles.card}>
        {yourDataRows().map((row, i) => {
          const isOff = row.key === "download" && isBusy;
          return (
            <Pressable
              key={row.key}
              accessibilityRole="button"
              accessibilityLabel={`${row.label}. ${row.hint}`}
              accessibilityState={{ disabled: isOff, busy: isOff }}
              disabled={isOff}
              onPress={press[row.key]}
              style={[styles.row, i > 0 && styles.line]}
            >
              <Icon
                name={row.danger ? "x" : "download"}
                color={row.danger ? colors.danger : colors.inkMuted}
              />
              <View style={styles.words}>
                <Text style={[styles.label, row.danger && styles.danger]}>{row.label}</Text>
                <Text style={styles.hint}>{row.hint}</Text>
              </View>
              <Icon name="chevron-forward" color={colors.inkFaint} />
            </Pressable>
          );
        })}
      </View>
      {view.lines.map((line) => (
        <FormNote key={line} tone={view.tryAgain ? "error" : "neutral"}>
          {line}
        </FormNote>
      ))}
      {view.tryAgain ? <TextLink onPress={() => void tryAgain()}>{view.tryAgain}</TextLink> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  title: { ...textStyles.headline, color: colors.ink },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 52,
    padding: space.lg,
  },
  line: { borderTopWidth: 1, borderTopColor: colors.separator },
  words: { flex: 1, gap: space.xs },
  label: { ...textStyles.body, color: colors.ink },
  danger: { color: colors.danger },
  hint: { ...textStyles.subhead, color: colors.inkMuted },
});
