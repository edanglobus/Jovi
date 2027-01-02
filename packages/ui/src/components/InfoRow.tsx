// Phone InfoRow (design/v4/ux-review/phone-tech-job.png): a GroupCard row to read, not to press. A small
// label over what matters.
import { directionMark } from "@jovi/shared";
import { Text, View } from "react-native";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import { Icon } from "./Icon";

export type InfoRowProps = {
  /** Left out: only the words. */
  icon?: IconName;
  label: string;
  value: string;
};

export function InfoRow({ icon, label, value }: InfoRowProps) {
  const colors = useColors();
  return (
    // One stop for a screen reader: the label, then the value.
    <View accessible className="min-h-11 flex-row items-center gap-3 px-4 py-[11px]">
      {icon ? (
        <View aria-hidden>
          <Icon name={icon} color={colors.fg.icon} />
        </View>
      ) : null}
      <View className="min-w-0 flex-1">
        <Text className="font-sans text-body-small text-text-tertiary">{label}</Text>
        <Text className="font-sans text-body font-[500] text-text-primary">{`${directionMark(value)}${value}`}</Text>
      </View>
    </View>
  );
}
