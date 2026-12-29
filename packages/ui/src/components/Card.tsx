// Phone Card (Ledger): white, 1 pt line, radius 24, padding 20.
import { View, type ViewProps } from "react-native";
import { useNewGroups } from "../group-look";
import type { NativeProps } from "../native-props";

export type CardProps = NativeProps<ViewProps>;

export function Card(props: CardProps) {
  const look = useNewGroups()
    ? "rounded-sheet p-4"
    : "rounded-phone-card border border-border-default p-5";
  return <View {...props} className={`${look} bg-bg-card`} />;
}
