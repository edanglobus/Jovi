// ListRows inside a ChartCard, with a line over each (design/v4/insights/phone-insights.png).

import { space, themed } from "@jovi/ui";
import { Children, isValidElement, type ReactNode } from "react";
import { View } from "react-native";

export function ChartRows({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return (
    <View>
      {Children.toArray(children).map((row) => (
        <View key={isValidElement(row) ? row.key : String(row)} style={styles.line}>
          <View style={styles.row}>{row}</View>
        </View>
      ))}
    </View>
  );
}

const useStyles = themed((colors) => ({
  line: { borderTopWidth: 1, borderColor: colors.border.default },
  // The row's own sides: its words start where the card's title does.
  row: { marginHorizontal: -space.lg },
}));
