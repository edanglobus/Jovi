// One row of the customers list (design Customers list / Default): name, phone · N jobs, and
// what they paid on the right. A tap opens the card.
import type { CustomerListItem } from "@jovi/shared";
import { colors, space, textStyles, typography } from "@jovi/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { customerRow } from "../customers";

export function CustomerRow({ item, onOpen }: { item: CustomerListItem; onOpen: () => void }) {
  const row = customerRow(item);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onOpen}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.who}>
        <Text style={styles.title}>{row.title}</Text>
        <Text style={styles.muted}>
          {t("customers.rowSubtitle", { phone: row.phone, jobs: row.jobs })}
        </Text>
      </View>
      <Text style={styles.money}>{row.spent}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  pressed: { opacity: 0.6 },
  who: { flex: 1, gap: space.xs },
  title: { ...textStyles.body, color: colors.ink },
  muted: { ...textStyles.subhead, color: colors.inkMuted },
  money: { ...textStyles.headline, fontFamily: typography.monoFamily, color: colors.ink },
});
