// A layer over every tab that ends where the tab bar starts: toasts stand in it (B351).
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useTabBarRoom } from "../hooks/use-tab-bar-room";

export function AboveTabBar({ children }: { children: ReactNode }) {
  const bottom = useTabBarRoom();
  return <View style={[styles.layer, { bottom }]}>{children}</View>;
}

const styles = StyleSheet.create({
  // The page under it still gets every touch beside a toast.
  layer: { position: "absolute", top: 0, start: 0, end: 0, pointerEvents: "box-none" },
});
