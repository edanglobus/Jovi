import type { MascotPose } from "@jovi/shared";
import asleep from "./assets/mascot-asleep.webp";
import lean from "./assets/mascot-lean.webp";
import peek from "./assets/mascot-peek.webp";
import thumbsUp from "./assets/mascot-thumbs-up.webp";
import wave from "./assets/mascot-wave.webp";
import withApp from "./assets/mascot-with-app.webp";

/** The poses the web shows. One more: add it to scripts/brand-mascot.mjs and run it. */
export const pictures = {
  asleep,
  lean,
  peek,
  "thumbs-up": thumbsUp,
  wave,
  "with-app": withApp,
} satisfies Partial<Record<MascotPose, string>>;

/** The product's character. Decoration only: silent to screen readers, so words must say it all. */
export function Mascot({
  pose,
  size,
}: {
  pose: Exclude<keyof typeof pictures, "with-app">;
  size: number;
}) {
  return (
    <img src={pictures[pose]} alt="" width={size} height={size} loading="lazy" decoding="async" />
  );
}
