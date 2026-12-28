// The bar at the bottom of a phone page about one thing: the one main button, always in the thumb's reach.
import type { ReactNode } from "react";
import { View, type ViewStyle } from "react-native";
import { useColors } from "../look";
import { TopFade } from "./TopFade";

const END = 16;
/** The room under a page's content: its bar's own, or the phone's home bar. */
export const footerRoom = (bottomInset: number) => bottomInset + END;

/** Over what scrolls, up from the bar. */
const FADE = 28;
const OVER: ViewStyle = { position: "absolute", start: 0, end: 0, top: -FADE, height: FADE };
/** TopFade the other way up. */
const TURNED: ViewStyle = { flex: 1, transform: [{ scaleY: -1 }] };

export function PageFooter({
  bottomInset,
  isFloating = false,
  children,
}: {
  bottomInset: number;
  /** On a page of the Servlex look: the button stands on the page, and what scrolls fades under it. */
  isFloating?: boolean;
  children: ReactNode;
}) {
  const { bg } = useColors();
  if (isFloating) {
    return (
      <View className="gap-2 bg-bg-page px-4" style={{ paddingBottom: footerRoom(bottomInset) }}>
        <View aria-hidden style={{ ...OVER, pointerEvents: "none" }}>
          <View style={TURNED}>
            <TopFade from={bg.page} height="100%" />
          </View>
        </View>
        {children}
      </View>
    );
  }
  return (
    <View
      className="gap-2 border-t border-border-default bg-bg-surface px-4 pt-3"
      style={{ paddingBottom: footerRoom(bottomInset) }}
    >
      {children}
    </View>
  );
}
