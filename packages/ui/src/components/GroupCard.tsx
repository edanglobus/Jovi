// Phone GroupCard (design/v4/ux-review/phone-owner-today.png): a title on a gray band, then ListRows
// with a line between.
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { Text, View, type ViewProps } from "react-native";
import type { NativeProps } from "../native-props";
import { LINE_SHADOW } from "../shadows";

export type GroupCardProps = Omit<NativeProps<ViewProps>, "children"> & {
  title?: string;
  /** Under the title, on the band ("6 jobs since Fri, Dec 18"). */
  line?: string | undefined;
  /** How many, at the end of the band ("3"). */
  count?: string | undefined;
  /** `count` in orange: what it says needs a look ("Mike is busy then"). */
  isCountWarning?: boolean;
  /** Money at the end of the band, strong: the rows' sum ("$161.00"). */
  amount?: string;
  /** At the end of the band (a tertiary sm Button). */
  action?: ReactElement | undefined;
  /** The `action` is a secondary Button: it has an edge to line up, so it keeps its room. */
  hasBoxedAction?: boolean;
  /** ListRows, one by one or a list; rows in one fragment get no lines. */
  children?: ReactNode;
  /** A calm line under the rows, or in their place when there are none. */
  note?: string;
};

// The first one has none: the band or the card's own line is above it.
const divider = (index: number) => (index > 0 ? "border-t border-border-default" : "border-t-0");

function Title({ title, line }: { title: string | undefined; line: string | undefined }) {
  return (
    <View className="min-w-0 shrink grow">
      <Text role="heading" className="font-sans text-body font-[600] text-text-primary">
        {title}
      </Text>
      {line ? <Text className="font-sans text-body-small text-text-tertiary">{line}</Text> : null}
    </View>
  );
}

function Count({ children, isWarning }: { children: string | undefined; isWarning: boolean }) {
  if (!children) return null;
  const color = isWarning ? "text-status-warning" : "text-text-tertiary";
  return (
    <Text className={`shrink text-right font-sans text-body-small tabular-nums ${color}`}>
      {children}
    </Text>
  );
}

export function GroupCard({
  title,
  line,
  count,
  isCountWarning = false,
  amount,
  action,
  hasBoxedAction = false,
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
          className={`min-h-10 flex-row items-center justify-between gap-4 bg-bg-selected px-4 ${action && !hasBoxedAction ? "py-0" : "py-2"}`}
        >
          <Title title={title} line={line} />
          <Count isWarning={isCountWarning}>{count}</Count>
          {amount ? (
            <Text className="font-sans text-body font-[600] tabular-nums text-text-primary">
              {amount}
            </Text>
          ) : null}
          {/* A tertiary action's words line up with the rows' end, not its padding. */}
          {action ? <View className={hasBoxedAction ? "" : "-me-3.5"}>{action}</View> : null}
        </View>
      ) : null}
      {rows.map((row, index) => (
        <View key={isValidElement(row) ? row.key : String(row)} className={divider(index)}>
          {row}
        </View>
      ))}
      {note ? (
        <View className={`px-4 py-3 ${divider(rows.length)}`}>
          <Text className="font-sans text-body-small text-text-tertiary">{note}</Text>
        </View>
      ) : null}
    </View>
  );
}
