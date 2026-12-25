import { Image } from "react-native";
import { pictures } from "./Mascot";

// Both ways: a phone starts from the file's own height, which wins over an aspect ratio. The page's
// box has the picture's shape.
const FILL = { width: "100%", height: "100%" } as const;

/** The mascot waving beside a phone that shows the app, one wide picture. Decoration only. */
export function MascotWithApp() {
  return (
    <Image
      source={pictures["with-app"]}
      style={FILL}
      resizeMode="contain"
      accessible={false}
      aria-hidden
      accessibilityIgnoresInvertColors
    />
  );
}
