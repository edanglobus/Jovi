// Phone PeekOver (design/v4/bax/phone-first-day.png), the web's twin: a picture that looks over a
// card's top edge. The cut under the body sits on the edge at every width; the hands hang over it.
import type { ReactNode } from "react";
import { Image, type ImageSourcePropType, View } from "react-native";

export type PeekOverProps = {
  /** A square picture with a clear background. */
  source: ImageSourcePropType;
  /** Its size at most; smaller when the card is narrow. */
  size: number;
  /** Where the figure starts, as a part of the picture's height. */
  top: number;
  /** Where the body is cut, as a part of the picture's height. */
  edge: number;
  /** The card. */
  children: ReactNode;
};

// Both ways: a phone starts from the file's own height, which wins over an aspect ratio.
const FILL = { width: "100%", height: "100%" } as const;

export function PeekOver({ source, size, top, edge, children }: PeekOverProps) {
  const seen = edge - top;
  return (
    <View>
      {/* The room over the card, as high as he is there. Over the card, silent, and no press lands on it. */}
      <View
        aria-hidden
        className="z-10 w-[78%] self-end"
        style={{ maxWidth: size, aspectRatio: 1 / seen, pointerEvents: "none" }}
      >
        <View className="absolute aspect-square w-full" style={{ top: `${(-top / seen) * 100}%` }}>
          <Image source={source} style={FILL} accessibilityIgnoresInvertColors />
        </View>
      </View>
      {children}
    </View>
  );
}
