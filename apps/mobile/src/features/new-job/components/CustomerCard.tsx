// A known customer under the phone: initial, name, past job count and last amount (F1).
import type { CustomerLookup } from "@jovi/shared";
import { colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { customerChipText } from "../customer-chip";

export function CustomerCard({ customer }: { customer: CustomerLookup }) {
  const name = customer.name ?? customer.phone;
  return (
    <View style={styles.card} accessible>
      <Text style={styles.initial}>{name.slice(0, 1).toUpperCase()}</Text>
      <View style={styles.text}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.count}>{customerChipText(customer)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.lg,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.accentSoft,
  },
  initial: { ...textStyles.headline, color: colors.accent, width: 28, textAlign: "center" },
  text: { flex: 1, gap: space.xs },
  name: { ...textStyles.headline, color: colors.ink },
  count: { ...textStyles.footnote, color: colors.accent },
});
