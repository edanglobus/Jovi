// Phone DropList (B1000): what fits the field over it, in a card that lies over the page. It takes no room, the
// gap of 8 between the fields neither, so nothing under it moves while it opens, changes and closes.
import type { ReactNode } from "react";
import { View } from "react-native";
import { FLOAT_SHADOW } from "../shadows";
import { GroupCard } from "./GroupCard";

/** Its parent needs `zIndex` over what comes after it. */
export function DropList({
  children,
  isInGroup = false,
}: {
  children: ReactNode;
  /** Under a row of a FieldGroup, which has no gap. */
  isInGroup?: boolean;
}) {
  return (
    <View className={`z-10 h-0 ${isInGroup ? "" : "-mt-2"}`}>
      <View
        className={`absolute inset-x-0 rounded-phone-card bg-bg-card ${isInGroup ? "top-1" : "top-2"}`}
        style={FLOAT_SHADOW}
      >
        <GroupCard>{children}</GroupCard>
      </View>
    </View>
  );
}
