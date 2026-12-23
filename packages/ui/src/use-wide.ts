import { useWindowDimensions } from "react-native";

/** Seven squares, or two columns of big amounts, need this much at normal text. */
const WIDE = 350;

/** False on a narrow phone (320) or with large text: stack or list then. Asks more than `useRoomy`. */
export function useWide(): boolean {
  const { width, fontScale } = useWindowDimensions();
  return width / fontScale >= WIDE;
}
