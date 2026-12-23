// Phone CompareTable (design/v4/insights/phone-my-month-employers.png): the same thing at two places, side
// by side with the best one marked. Three places, long names or large text: each row lists them under it.
import { Text, View } from "react-native";
import { useWide } from "../use-wide";

export type CompareTableCell = {
  text: string;
  /** The best one: blue on blue, and `markWords` says it. */
  marked?: boolean;
  /** Read aloud, and shown when the row is a list: "Best pay". */
  markWords?: string;
};

export type CompareTableProps = {
  /** What the rows are, then a name per cell. */
  columns: readonly string[];
  rows: readonly {
    id: string;
    label: string;
    line: string;
    /** One per name. */
    cells: readonly CompareTableCell[];
  }[];
};

const LONGEST_WORD = 10;
/** Room of a name in capitals: the whole name when short, else its longest word. */
const LETTER = 8.5;

const longest = (name: string) => Math.max(...name.split(/\s+/).map((word) => word.length));
const widthOf = (name: string) =>
  Math.max(60, (name.length <= LONGEST_WORD + 1 ? name.length : longest(name)) * LETTER + 8);

export function CompareTable({ columns, rows }: CompareTableProps) {
  const wide = useWide();
  const [what = "", ...names] = columns;
  const isWide = wide && names.length === 2 && names.every((name) => longest(name) <= LONGEST_WORD);
  return (
    <View>
      {isWide ? (
        <View aria-hidden className="flex-row items-end gap-2 pb-2">
          <HeadText words={what} />
          {names.map((name) => (
            <HeadText key={name} words={name} width={widthOf(name)} />
          ))}
        </View>
      ) : null}
      {rows.map(({ id, label, line, cells }) => (
        <View
          key={id}
          accessible
          aria-label={spokenRow(label, line, cells, names)}
          className={`border-t border-border-default py-2.5 ${isWide ? "flex-row items-center gap-2" : "gap-1"}`}
        >
          <View className={isWide ? "min-w-0 flex-1" : "min-w-0"}>
            <Text className="font-sans text-body font-[500] text-text-primary">{label}</Text>
            <Text className="font-sans text-body-small text-text-tertiary">{line}</Text>
          </View>
          {names.map((name, index) => {
            const cell = cells[index];
            if (!cell) return null;
            return isWide ? (
              <View key={name} style={{ width: widthOf(name) }} className="items-end">
                <Amount cell={cell} />
              </View>
            ) : (
              <View key={name} className="flex-row flex-wrap items-center gap-x-2">
                <Text className="shrink grow font-sans text-body-small text-text-secondary">
                  {name}
                </Text>
                {cell.marked && cell.markWords ? (
                  <Text className="font-sans text-caption text-chart-best">{cell.markWords}</Text>
                ) : null}
                <Amount cell={cell} />
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const spokenRow = (
  label: string,
  line: string,
  cells: readonly CompareTableCell[],
  names: readonly string[],
) =>
  [
    label,
    line,
    ...cells.flatMap(({ text, marked, markWords }, index) => [
      `${names[index]} ${text}`,
      ...(marked && markWords ? [markWords] : []),
    ]),
  ].join(", ");

function HeadText({ words, width }: { words: string; width?: number }) {
  return (
    <Text
      style={width === undefined ? undefined : { width }}
      className={`font-sans text-caption uppercase tracking-[0.04em] text-text-tertiary ${width === undefined ? "flex-1" : "text-end"}`}
    >
      {words}
    </Text>
  );
}

function Amount({ cell: { text, marked = false } }: { cell: CompareTableCell }) {
  return (
    <View
      className={`rounded-control px-2 py-1 ${marked ? "bg-status-info-bg" : "-me-2 bg-transparent"}`}
    >
      <Text
        className={`font-sans text-body tabular-nums ${marked ? "font-[600] text-chart-best" : "font-[500] text-text-primary"}`}
      >
        {text}
      </Text>
    </View>
  );
}
