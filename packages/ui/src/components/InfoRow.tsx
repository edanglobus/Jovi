// Phone InfoRow (design/v4/ux-review/phone-tech-job.png): a GroupCard row to read. A small label over
// what matters. With `copy` a press on the row copies it (design/v4/job-actions/phone-tech-job.png).
import { tokens } from "@jovi/tokens";
import { Pressable, Text, View } from "react-native";
import type { IconName } from "../icons/names";
import { Icon } from "./Icon";

export type InfoRowCopy = {
  /** What a press does, for a screen reader: "Copy the address". */
  spoken: string;
  onPress: () => void;
  /** "Copied" while it says so, else null. */
  done: string | null;
};

export type InfoRowProps = {
  icon: IconName;
  label: string;
  value: string;
  copy?: InfoRowCopy | undefined;
};

const ROW = "min-h-11 flex-row items-center gap-3 px-4 py-[11px]";

function Words({ icon, label, value }: Omit<InfoRowProps, "copy">) {
  return (
    <>
      <View aria-hidden>
        <Icon name={icon} color={tokens.color.semantic.fg.icon} />
      </View>
      <View className="min-w-0 flex-1">
        <Text className="font-sans text-body-small text-text-tertiary">{label}</Text>
        <Text className="font-sans text-body font-[500] text-text-primary">{value}</Text>
      </View>
    </>
  );
}

export function InfoRow({ copy, ...words }: InfoRowProps) {
  if (!copy) {
    return (
      // One stop for a screen reader: the label, then the value.
      <View accessible className={ROW}>
        <Words {...words} />
      </View>
    );
  }
  const { spoken, onPress, done } = copy;
  return (
    <Pressable role="button" aria-label={`${spoken}, ${words.value}`} onPress={onPress}>
      {({ pressed }) => (
        <View className={`${ROW} ${pressed ? "bg-bg-selected" : "bg-transparent"}`}>
          <Words {...words} />
          {done ? (
            <Text className="font-sans text-body-small font-[500] text-text-link">{done}</Text>
          ) : null}
          <View aria-hidden>
            <Icon name={done ? "check" : "copy"} color={tokens.color.semantic.text.link} />
          </View>
        </View>
      )}
    </Pressable>
  );
}
