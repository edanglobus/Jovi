// New job / Business picker / Sheet (design N.2): "Create this job for", one line per business
// (initial, name, "You own it" or "You take jobs here") and a check on the chosen one. Words and
// lines come from pickerSheet in ../business.ts.
import { radius, space, textStyles, themed } from "@jovi/ui";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { pickerSheet } from "../business";

export function BusinessPickerSheet({
  open,
  sheet,
  onPick,
  onClose,
}: {
  open: boolean;
  sheet: ReturnType<typeof pickerSheet> | null;
  onPick: (businessId: string) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  return (
    <Modal
      visible={open && sheet !== null}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("newJob.business.close")}
        style={styles.shade}
        onPress={onClose}
      />
      {sheet ? (
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={styles.head}>
            <Text accessibilityRole="header" style={styles.title}>
              {sheet.title}
            </Text>
            <Text style={styles.body}>{sheet.body}</Text>
          </View>
          <ScrollView style={styles.list}>
            {sheet.lines.map((line, index) => (
              <Pressable
                key={line.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: line.checked }}
                onPress={() => onPick(line.id)}
                style={({ pressed }) => [
                  styles.row,
                  index > 0 && styles.rowLine,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.avatar}>
                  <Text style={styles.initial}>{line.initial}</Text>
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.name} numberOfLines={1}>
                    {line.name}
                  </Text>
                  <Text style={styles.subtitle}>{line.subtitle}</Text>
                </View>
                {line.checked ? <Text style={styles.check}>✓</Text> : null}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  shade: { flex: 1 },
  sheet: {
    maxHeight: "90%",
    gap: space.lg,
    padding: space.xl,
    paddingBottom: space.xxl,
    borderTopStartRadius: radius.xl,
    borderTopEndRadius: radius.xl,
    backgroundColor: colors.legacy.surface,
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: radius.full,
    backgroundColor: colors.legacy.separator,
  },
  head: { gap: space.xs },
  title: { ...textStyles.title2, color: colors.legacy.ink },
  body: { ...textStyles.callout, color: colors.legacy.inkMuted },
  list: { borderRadius: radius.lg, backgroundColor: colors.legacy.background },
  row: { flexDirection: "row", alignItems: "center", gap: space.lg, padding: space.lg },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.legacy.separator },
  pressed: { opacity: 0.85 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.legacy.accentSoft,
  },
  initial: { ...textStyles.headline, color: colors.legacy.accent },
  rowText: { flex: 1, gap: space.xs },
  name: { ...textStyles.headline, color: colors.legacy.ink },
  subtitle: { ...textStyles.callout, color: colors.legacy.inkMuted },
  check: { ...textStyles.headline, color: colors.legacy.accent },
}));
