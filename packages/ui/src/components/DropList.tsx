// Phone DropList (B1000): what fits the field over it, in a card that lies over the page. It takes no room, the
// gap of 8 between the fields neither, so nothing under it moves while it opens, changes and closes.
import type { ReactNode } from "react";
import { View } from "react-native";
import { FLOAT_SHADOW } from "../shadows";
import { GroupCard } from "./GroupCard";

/** Its parent needs `zIndex` over what comes after it. */
export function DropList({ children }: { children: ReactNode }) {
  return (
    <View className="z-10 -mt-2 h-0">
      <View className="absolute inset-x-0 top-2 rounded-phone-card bg-bg-card" style={FLOAT_SHADOW}>
        <GroupCard>{children}</GroupCard>
      </View>
    </View>
  );
}
