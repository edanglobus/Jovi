import type { MascotPose } from "@jovi/shared";
import { Image } from "react-native";

/** The poses the phone shows. One more: add it to scripts/brand-mascot.mjs and run it. */
export const pictures = {
  asleep: require("../../../assets/mascot-asleep.webp"),
  lean: require("../../../assets/mascot-lean.webp"),
  peek: require("../../../assets/mascot-peek.webp"),
  sticker: require("../../../assets/mascot-sticker.webp"),
  "thumbs-up": require("../../../assets/mascot-thumbs-up.webp"),
  unplugged: require("../../../assets/mascot-unplugged.webp"),
  wave: require("../../../assets/mascot-wave.webp"),
  "with-app": require("../../../assets/mascot-with-app.webp"),
} satisfies Partial<Record<MascotPose, number>>;

/**
 * The product's character. Decoration only: silent to screen readers, so words must say it all.
 * Without a `size` he fills the room he is given.
 */
export function Mascot({
  pose,
  size = "100%",
}: {
  pose: Exclude<keyof typeof pictures, "with-app">;
  size?: number | "100%";
}) {
  return (
    <Image
      source={pictures[pose]}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessible={false}
      aria-hidden
      accessibilityIgnoresInvertColors
    />
  );
}
