import type { MascotPose } from "@jovi/shared";
import { Image, Platform } from "react-native";
import { MASCOT_START } from "./mascot-start";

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
 * Without a `size` he fills the room he is given; "start" is his size while the app opens.
 */
export function Mascot({
  pose,
  size = "100%",
}: {
  pose: Exclude<keyof typeof pictures, "with-app">;
  size?: number | "100%" | "start";
}) {
  const side = size === "start" ? MASCOT_START[Platform.OS === "ios" ? "ios" : "android"] : size;
  return (
    <Image
      source={pictures[pose]}
      style={{ width: side, height: side }}
      resizeMode="contain"
      accessible={false}
      aria-hidden
      accessibilityIgnoresInvertColors
    />
  );
}
