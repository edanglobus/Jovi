// Phone FactRows (design/v4/servlex-look, a job's page): what a thing is, one fact a row: its name in gray, what it
// is at the end, and a blue word that changes it.
import { lineMark } from "@jovi/shared";
import { Fragment } from "react";
import { Text, View } from "react-native";
import { DimmingPressable } from "./PressArea";

export type FactRow = {
  key: string;
  label: string;
  value: string;
  /** The sum of the rows over it: larger. */
  isTotal?: boolean;
  /** Money that is theirs: green. */
  isMine?: boolean;
  /** "Change", after the value. `spoken` says what: "Change the tech". */
  action?: { label: string; spoken: string; onPress: () => void } | undefined;
  /** A press on the row copies it. `spoken`: "Copy the address". `done`: "Copied", in the label's place. */
  copy?: { spoken: string; done: string | null; onPress: () => void } | undefined;
};

export type FactRowsProps = { rows: readonly FactRow[] };

function Words({ row: { label, value, isTotal = false, isMine = false, copy } }: { row: FactRow }) {
  return (
    <>
      <Text
        className={`font-sans text-body ${isTotal ? "font-[600] text-text-primary" : copy?.done ? "text-text-link" : "text-text-tertiary"}`}
      >
        {copy?.done ?? label}
      </Text>
      <Text
        className={`ms-auto shrink text-right font-sans tabular-nums ${isMine ? "font-[600] text-status-success" : "text-text-primary"} ${isTotal ? "text-heading-2" : "text-body"}`}
      >
        {`${lineMark(value)}${value}`}
      </Text>
    </>
  );
}

/** Large text, or a long value: it goes under its name. */
const WORDS = "min-h-11 min-w-0 shrink grow flex-row flex-wrap items-center gap-x-4 py-[11px]";

function Row({ row }: { row: FactRow }) {
  const { action, copy } = row;
  return (
    <View className="flex-row items-center px-4">
      {copy ? (
        <DimmingPressable
          role="button"
          aria-label={`${copy.done ?? copy.spoken}, ${row.value}`}
          onPress={copy.onPress}
          className={WORDS}
        >
          <Words row={row} />
        </DimmingPressable>
      ) : (
        <View accessible className={WORDS}>
          <Words row={row} />
        </View>
      )}
      {action ? (
        <DimmingPressable
          role="button"
          aria-label={action.spoken}
          onPress={action.onPress}
          className="-me-2 min-h-11 justify-center px-2"
        >
          <Text className="font-sans text-body font-[500] text-text-link">{action.label}</Text>
        </DimmingPressable>
      ) : null}
    </View>
  );
}

export function FactRows({ rows }: FactRowsProps) {
  if (rows.length === 0) return null;
  return (
    <View className="overflow-hidden rounded-sheet bg-bg-card">
      {rows.map((row, index) => (
        <Fragment key={row.key}>
          {index > 0 ? <View className="mx-4 border-t border-border-default" /> : null}
          <Row row={row} />
        </Fragment>
      ))}
    </View>
  );
}
