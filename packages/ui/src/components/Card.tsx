// Phone Card (Ledger): white, 1 pt line, radius 24, padding 20.
import { View, type ViewProps } from "react-native";
import type { NativeProps } from "../native-props";

export type CardProps = NativeProps<ViewProps>;

export function Card(props: CardProps) {
  return (
    <View
      {...props}
      className="rounded-phone-card border border-border-default bg-bg-surface p-5"
    />
  );
}
