// Phone GroupCard (design/v4/ux-review/phone-owner-today.png): a title on a gray band, then ListRows
// with a line between.
import type { StepColor } from "@jovi/shared";
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { Text, View, type ViewProps } from "react-native";
import { useNewGroups } from "../group-look";
import { useColors } from "../look";
import type { NativeProps } from "../native-props";
import { LINE_SHADOW } from "../shadows";

export type GroupCardProps = Omit<NativeProps<ViewProps>, "children"> & {
  title?: string | undefined;
  /** On a page of the Servlex look the title may have the color of its step ("Who can take it", orange). */
  titleStep?: StepColor | undefined;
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

type HeadKey =
  | "title"
  | "titleStep"
  | "line"
  | "count"
  | "isCountWarning"
  | "amount"
  | "action"
  | "note";
type OpenProps = { [Key in HeadKey]: GroupCardProps[Key] | undefined } & {
  rows: ReturnType<typeof Children.toArray>;
  rest: NativeProps<ViewProps>;
};

/** On a page of the Servlex look: the title over the card, and lines that start at the words. */
function OpenGroup({
  title,
  titleStep,
  line,
  count,
  isCountWarning = false,
  amount,
  action,
  note,
  rows,
  rest,
}: OpenProps) {
  const { step } = useColors();
  return (
    <View {...rest} className="gap-2">
      {title || action ? (
        <View className="flex-row items-center justify-between gap-4 px-1">
          <View className="min-w-0 shrink grow">
            <Text
              role="heading"
              className="font-sans text-title leading-[24px] text-text-primary"
              style={titleStep ? { color: step[`${titleStep}Text`] } : undefined}
            >
              {title}
            </Text>
            {line ? (
              <Text className="font-sans text-body-small text-text-secondary">{line}</Text>
            ) : null}
          </View>
          <Count isWarning={isCountWarning}>{count}</Count>
          {amount ? (
            <Text className="font-sans text-body-small tabular-nums text-text-secondary">
              {amount}
            </Text>
          ) : null}
          {action}
        </View>
      ) : null}
      {rows.length > 0 || note ? (
        <View className="overflow-hidden rounded-sheet bg-bg-card">
          {rows.map((row, index) => (
            <View key={isValidElement(row) ? row.key : String(row)}>
              {index > 0 ? <View className="ms-4 border-t border-border-default" /> : null}
              {row}
            </View>
          ))}
          {note ? (
            <Text className="px-4 py-3 font-sans text-body-small text-text-tertiary">{note}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function GroupCard({
  title,
  titleStep,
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
  if (useNewGroups()) {
    const head = { title, titleStep, line, count, isCountWarning, amount, action, note };
    return <OpenGroup {...head} rows={rows} rest={{ ...props, style }} />;
  }
  return (
    <View
      {...props}
      style={[LINE_SHADOW, style]}
      className="overflow-hidden rounded-phone-card border border-border-default bg-bg-card"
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
