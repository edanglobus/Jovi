// A small label over its value: the customer's numbers side by side, then how to reach them
// (design/v4/calendar-customers/phone-customer.png). Rows of a GroupCard.
import { tokens } from "@jovi/shared";
import { StyleSheet, Text, View } from "react-native";

export interface FactItem {
  label: string;
  value: string;
}

/** The numbers wrap when large text or a big amount leaves no room. */
export function FactNumbers({ items }: { items: FactItem[] }) {
  return (
    <View style={styles.numbers}>
      {items.map(({ label, value }) => (
        <View key={label} accessible style={[styles.fact, styles.number]}>
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.big}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

export function Fact({ label, value }: FactItem) {
  return (
    <View accessible style={styles.fact}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const { text, border } = tokens.color.semantic;

const styles = StyleSheet.create({
  // Every number has a line above and before it; this hides the outer ones under the card's edge.
  numbers: { flexDirection: "row", flexWrap: "wrap", marginTop: -1, marginStart: -1 },
  fact: { paddingHorizontal: tokens.space[4], paddingVertical: tokens.space[3] },
  number: {
    flexGrow: 1,
    borderTopWidth: 1,
    borderStartWidth: 1,
    borderColor: border.default,
  },
  label: { ...tokens.text.bodySmall, color: text.tertiary },
  value: { ...tokens.text.body, color: text.primary },
  big: { ...tokens.text.title, fontVariant: ["tabular-nums"], color: text.primary },
});
