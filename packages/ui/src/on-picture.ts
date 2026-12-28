// Words with no card of their own, on a page with a picture behind it: the drawing can be under them, so
// they get a back of the card's color. In a card it can't be seen, and it takes no room.
import { createContext, useContext } from "react";
import type { ViewStyle } from "react-native";
import { useColors } from "./look";

/** Set by the page that has the picture. */
export const OnPictureContext = createContext(false);

const SIDE = 6;

/** The back for a line of words; nothing on a page with no picture. */
export function useWordsBack(): ViewStyle | undefined {
  const isOnPicture = useContext(OnPictureContext);
  const { bg } = useColors();
  if (!isOnPicture) return undefined;
  return {
    backgroundColor: bg.card,
    borderRadius: 8,
    overflow: "hidden",
    paddingHorizontal: SIDE,
    marginHorizontal: -SIDE,
  };
}
