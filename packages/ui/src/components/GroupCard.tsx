// Phone GroupCard (design/v4/ux-review/phone-owner-today.png): a title on a gray band, then ListRows
// with a line between.
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { Text, View, type ViewProps } from "react-native";
import type { NativeProps } from "../native-props";
import { LINE_SHADOW } from "../shadows";

export type GroupCardProps = Omit<NativeProps<ViewProps>, "children"> & {
  title?: string;
  /** How many, at the end of the band ("3"). */
  count?: string;
  /** Money at the end of the band, strong: the rows' sum ("$161.00"). */
  amount?: string;
  /** At the end of the band (a tertiary sm Button). */
  action?: ReactElement;
  /** ListRows, one by one or a list; rows in one fragment get no lines. */
  children?: ReactNode;
  /** A calm line under the rows, or in their place when there are none. */
  note?: string;
};

// The first one has none: the band or the card's own line is above it.
const line = (index: number) => (index > 0 ? "border-t border-border-default" : "border-t-0");

export function GroupCard({
  title,
  count,
  amount,
  action,
  children,
  note,
  style,
  ...props
}: GroupCardProps) {
  const rows = Children.toArray(children);
  return (
    <View
      {...props}
      style={[LINE_SHADOW, style]}
      className="overflow-hidden rounded-phone-card border border-border-default bg-bg-surface"
    >
      {title || action ? (
        <View
          className={`min-h-10 flex-row items-center justify-between gap-4 bg-bg-selected px-4 ${action ? "py-0" : "py-2"}`}
        >
          <Text role="heading" className="shrink font-sans text-body font-[600] text-text-primary">
            {title}
          </Text>
          {count ? (
            <Text className="font-sans text-body-small tabular-nums text-text-tertiary">
              {count}
            </Text>
          ) : null}
          {amount ? (
            <Text className="font-sans text-body font-[600] tabular-nums text-text-primary">
              {amount}
            </Text>
          ) : null}
          {/* The action's words line up with the rows' end, not its padding. */}
          {action ? <View className="-me-3.5">{action}</View> : null}
        </View>
      ) : null}
      {rows.map((row, index) => (
        <View key={isValidElement(row) ? row.key : String(row)} className={line(index)}>
          {row}
        </View>
      ))}
      {note ? (
        <View className={`px-4 py-3 ${line(rows.length)}`}>
          <Text className="font-sans text-body-small text-text-tertiary">{note}</Text>
        </View>
      ) : null}
    </View>
  );
}
