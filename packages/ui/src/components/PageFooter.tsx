// The bar at the bottom of a phone page about one thing: the one main button, always in the thumb's reach.
import type { ReactNode } from "react";
import { View } from "react-native";

const END = 16;
/** The room under a page's content: its bar's own, or the phone's home bar. */
export const footerRoom = (bottomInset: number) => bottomInset + END;

export function PageFooter({
  bottomInset,
  children,
}: {
  bottomInset: number;
  children: ReactNode;
}) {
  return (
    <View
      className="gap-2 border-t border-border-default bg-bg-surface px-4 pt-3"
      style={{ paddingBottom: footerRoom(bottomInset) }}
    >
      {children}
    </View>
  );
}
