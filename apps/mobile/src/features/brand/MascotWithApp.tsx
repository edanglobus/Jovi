import { MASCOT_WITH_APP } from "@jovi/shared";
import { Image } from "react-native";
import { pictures } from "./Mascot";

const { width, height } = MASCOT_WITH_APP;
const WIDE = { width: "100%", maxHeight: "100%", aspectRatio: width / height } as const;

/** The mascot waving with a hand on a phone that shows the app, one wide picture. Decoration only. */
export function MascotWithApp() {
  return (
    <Image
      source={pictures["with-app"]}
      style={WIDE}
      resizeMode="contain"
      accessible={false}
      aria-hidden
      accessibilityIgnoresInvertColors
    />
  );
}
