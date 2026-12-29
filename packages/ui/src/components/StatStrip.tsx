// Phone StatStrip (design/v4/insights/phone-my-month.png): a few numbers in one card, two by two; one
// under the other with large text. The web's twin.
import { Text, View } from "react-native";
import { useNewGroups } from "../group-look";
import { LINE_SHADOW } from "../shadows";
import { useRoomy } from "../use-roomy";

export type StatStripItem = {
  label: string;
  value: string;
  /** A short line under the value. */
  line?: string;
};

export type StatStripProps = { items: readonly StatStripItem[] };

export function StatStrip({ items }: StatStripProps) {
  const inRow = useRoomy() ? 2 : 1;
  const isNew = useNewGroups();
  const rows = Array.from({ length: Math.ceil(items.length / inRow) }, (_, index) =>
    items.slice(index * inRow, (index + 1) * inRow),
  );
  return (
    <View
      style={isNew ? undefined : LINE_SHADOW}
      className={`overflow-hidden bg-bg-card ${isNew ? "rounded-sheet" : "rounded-phone-card border border-border-default"}`}
    >
      {rows.map((row, index) => (
        <View
          key={row[0]?.label}
          className={`flex-row ${index > 0 ? "border-t border-border-default" : "border-t-0"}`}
        >
          {row.map(({ label, value, line }, place) => (
            <View
              key={label}
              accessible
              className={`flex-1 px-5 py-4 ${place > 0 ? "border-s border-border-default" : "border-s-0"}`}
            >
              <Text className="font-sans text-body-small text-text-tertiary">{label}</Text>
              <Text className="font-sans text-heading-2 tabular-nums text-text-primary">
                {value}
              </Text>
              {line ? (
                <Text className="font-sans text-body-small text-text-tertiary">{line}</Text>
              ) : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
