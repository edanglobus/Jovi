// An SVG of 100% keeps the size it was first drawn at on an iPhone: a card that grows leaves a hard line (B1003).
import { useCallback, useRef, useState } from "react";
import type { LayoutChangeEvent } from "react-native";

/** `key` changes when the box does, so what has it is drawn again. Not for the first size: that is drawn right. */
export function useBoxKey(): { key: string; onLayout: (event: LayoutChangeEvent) => void } {
  const first = useRef<string | null>(null);
  const [key, setKey] = useState("");
  const onLayout = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    const size = `${Math.round(layout.width)}x${Math.round(layout.height)}`;
    first.current ??= size;
    setKey((now) => (now === "" && size === first.current ? now : size));
  }, []);
  return { key, onLayout };
}
