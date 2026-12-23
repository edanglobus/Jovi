import { tabBarRoom } from "@jovi/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** What a list on a tab keeps free at its end, so the tab bar covers none of it. */
export const useTabBarRoom = () => tabBarRoom(useSafeAreaInsets().bottom);
