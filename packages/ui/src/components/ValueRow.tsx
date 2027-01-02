// Phone ValueRow (design/v4/servlex-look/new-job-and-who-goes, 1): FieldRow's twin for a value that is picked in a
// sheet. Empty it has its name and "Add"; filled in it has the value, and the whole row opens the sheet.
import { Text, View } from "react-native";
import type { JobTypeIconName } from "../icons/job-type-names";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";
import { RowButton } from "./RowButton";

export type ValueRowProps = {
  icon: IconName | JobTypeIconName;
  label: string;
  /** Empty: nothing is filled in. */
  value: string;
  add: string;
  error?: string | undefined;
  onPress: () => void;
};

export function ValueRow({ icon, label, value, add, error, onPress }: ValueRowProps) {
  const { fg, status } = useColors();
  const start = (
    <>
      <View aria-hidden>
        <Icon name={icon} size={20} color={error ? status.danger : fg.brand} />
      </View>
      <Text
        className={`min-w-0 shrink grow basis-32 font-sans text-[16px] leading-[22px] ${value ? "font-[500] text-text-primary" : "text-text-tertiary"}`}
      >
        {value || label}
      </Text>
      {error ? (
        <Text role="alert" className="font-sans text-label font-[500] text-status-danger">
          {error}
        </Text>
      ) : null}
    </>
  );
  // `content-center`: a row that may wrap stands at the top of its height else.
  const row = "min-h-12 flex-row flex-wrap content-center items-center gap-x-3 px-4 py-1.5";
  if (!value) {
    return (
      // The whole row opens it, filled in or not; a screen reader has the one button.
      <DimmingPressable accessible={false} onPress={onPress} className={row}>
        {start}
        <RowButton icon="plus" aria-label={`${add}: ${label}`} onPress={onPress}>
          {add}
        </RowButton>
      </DimmingPressable>
    );
  }
  return (
    <DimmingPressable
      role="button"
      aria-label={[label, value, error].filter(Boolean).join(", ")}
      onPress={onPress}
      className={row}
    >
      {start}
      <View aria-hidden>
        <Icon name="chevron-forward" size={18} color={fg.icon} />
      </View>
    </DimmingPressable>
  );
}
