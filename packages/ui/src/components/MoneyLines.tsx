// Phone MoneyLines (design/v4/ux-review/phone-close-job.png): a few amounts with what each one is,
// and a calm line that explains them. Money that comes to the reader is green.
import { Text, View } from "react-native";
import { useNewGroups } from "../group-look";

export type MoneyLine = {
  key: string;
  label: string;
  amount: string;
  /** What it was and what it is now, which `amount` says in one line: the old one is struck through, `read` is for a screen reader. */
  change?: { before: string; after: string; read: string };
  /** `quiet`: smaller, for what adds up to the line after it. */
  look?: "neutral" | "positive" | "quiet";
};

export type MoneyLinesProps = {
  lines: readonly MoneyLine[];
  note?: string;
};

/** The Servlex look ("Fix the amount"): one line counts, what is theirs or else the last; the others are quiet. */
function newLooks(lines: readonly MoneyLine[]) {
  const mine = lines.findIndex(({ look }) => look === "positive");
  const counts = mine === -1 ? lines.length - 1 : mine;
  return (index: number) =>
    index === counts
      ? { label: "font-[600] text-text-primary", amount: "text-[20px] leading-[26px] font-[700]" }
      : { label: "text-text-secondary", amount: "text-body" };
}

const oldLooks = (lines: readonly MoneyLine[]) => (index: number) =>
  lines[index]?.look === "quiet"
    ? { label: "text-text-secondary", amount: "text-body" }
    : { label: "text-text-primary", amount: "text-heading-2" };

export function MoneyLines({ lines, note }: MoneyLinesProps) {
  const isNew = useNewGroups();
  const lookOf = isNew ? newLooks(lines) : oldLooks(lines);
  const line = "border-t border-border-default pt-2.5";
  return (
    <View className={isNew ? "gap-2.5" : "gap-3"}>
      {lines.map(({ key, label, amount, change, look }, index) => (
        // One stop for a screen reader. Large text puts the amount under its words.
        <View
          key={key}
          accessible
          {...(isNew && change && { "aria-label": `${label}, ${change.read}` })}
          className={`flex-row flex-wrap items-baseline justify-between gap-x-4 ${isNew && index > 0 ? line : ""}`}
        >
          <Text className={`font-sans text-body ${lookOf(index).label}`}>{label}</Text>
          {isNew && change ? (
            <Text className={`font-sans tabular-nums ${lookOf(index).amount} text-text-primary`}>
              <Text className="text-text-tertiary line-through">{change.before}</Text>
              {`  ${change.after}`}
            </Text>
          ) : (
            <Text
              className={`font-sans tabular-nums ${lookOf(index).amount} ${look === "positive" ? "text-status-success" : "text-text-primary"}`}
            >
              {amount}
            </Text>
          )}
        </View>
      ))}
      {note ? <Text className="font-sans text-body-small text-text-tertiary">{note}</Text> : null}
    </View>
  );
}
