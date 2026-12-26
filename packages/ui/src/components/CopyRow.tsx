// Phone CopyRow (B772): an InfoRow that a press copies. It names no color of its own, so it follows the
// page's look through the parts in it.
import { Pressable, Text, View } from "react-native";
import { Icon } from "./Icon";
import { InfoRow, type InfoRowProps } from "./InfoRow";

export type CopyRowProps = InfoRowProps & {
  /** What a press does, for a screen reader: "Copy the address". */
  spoken: string;
  onPress: () => void;
  /** "Copied" while it says so, else null. */
  done: string | null;
};

export function CopyRow({ spoken, onPress, done, ...row }: CopyRowProps) {
  return (
    <Pressable role="button" aria-label={`${spoken}, ${row.value}`} onPress={onPress}>
      {({ pressed }) => (
        <View
          className={`flex-row items-center pe-4 ${pressed ? "bg-bg-selected" : "bg-transparent"}`}
        >
          <View className="flex-1">
            <InfoRow {...row} />
          </View>
          {done ? (
            <Text className="pe-3 font-sans text-body-small font-[500] text-text-link">{done}</Text>
          ) : null}
          <View aria-hidden>
            <Icon name={done ? "check" : "copy"} />
          </View>
        </View>
      )}
    </Pressable>
  );
}
