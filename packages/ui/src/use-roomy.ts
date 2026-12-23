import { useWindowDimensions } from "react-native";

/** The width of a small phone at normal text, less a little for its margins. */
const ROOMY = 300;

/** False when large text (or a very narrow screen) would cut words that stand side by side. */
export function useRoomy(): boolean {
  const { width, fontScale } = useWindowDimensions();
  return width / fontScale >= ROOMY;
}
