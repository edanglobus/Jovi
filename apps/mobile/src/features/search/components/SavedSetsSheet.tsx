// Jobs / Saved sets / Sheet (design N.6): title, subtitle, one row per set (bookmark, name,
// summary, chevron) and "Save current filters". The words and rows come from savedSetsView.
import { Button, colors, Icon, radius, space, textStyles } from "@jovi/ui";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { SavedSetsView } from "../search";

export function SavedSetsSheet({
  open,
  view,
  message,
  onPick,
  onSave,
  onClose,
}: {
  open: boolean;
  view: SavedSetsView;
  message: string | null;
  onPick: (id: string) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("search.savedSets.close")}
        style={styles.shade}
        onPress={onClose}
      />
      <View style={styles.sheet}>
        <View style={styles.grabber} />
        <View style={styles.head}>
          <Text accessibilityRole="header" style={styles.title}>
            {view.title}
          </Text>
          <Text style={styles.subtitle}>{view.subtitle}</Text>
        </View>
        {view.rows.length > 0 ? (
          <ScrollView style={styles.list}>
            {view.rows.map((row, index) => (
              <Pressable
                key={row.id}
                accessibilityRole="button"
                onPress={() => onPick(row.id)}
                style={({ pressed }) => [
                  styles.row,
                  index > 0 && styles.rowLine,
                  pressed && styles.pressed,
                ]}
              >
                <Icon name="bookmark" color={colors.accent} />
                <View style={styles.rowText}>
                  <Text style={styles.name} numberOfLines={1}>
                    {row.name}
                  </Text>
                  <Text style={styles.summary} numberOfLines={1}>
                    {row.summary}
                  </Text>
                </View>
                <Icon name="chevron-forward" color={colors.inkMuted} />
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        {view.save ? <Button variant="tinted" label={view.save} onPress={onSave} /> : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}
        {view.hint ? <Text style={styles.summary}>{view.hint}</Text> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1 },
  sheet: {
    maxHeight: "90%",
    gap: space.lg,
    padding: space.xl,
    paddingBottom: space.xxl,
    borderTopStartRadius: radius.xl,
    borderTopEndRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: radius.full,
    backgroundColor: colors.separator,
  },
  head: { gap: space.xs },
  title: { ...textStyles.title2, color: colors.ink },
  subtitle: { ...textStyles.callout, color: colors.inkMuted },
  list: { borderRadius: radius.lg, backgroundColor: colors.background },
  row: { flexDirection: "row", alignItems: "center", gap: space.lg, padding: space.lg },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
  pressed: { opacity: 0.85 },
  rowText: { flex: 1, gap: space.xs },
  name: { ...textStyles.headline, color: colors.ink },
  summary: { ...textStyles.callout, color: colors.inkMuted },
  message: { ...textStyles.callout, color: colors.danger },
});
