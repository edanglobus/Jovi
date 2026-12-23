// The product's character. Pictures: design/v4/bax/poses, one file per pose. New look or name:
// design/brand/README.md.

/** Everything he can do in a picture; each name is a file in the pictures folder. */
export const MASCOT_POSES = [
  "asleep",
  "check",
  "face",
  "face-happy",
  "lean",
  "paid",
  "peek",
  "sticker",
  "thumbs-up",
  "trophy",
  "unplugged",
  "wave",
  "with-app",
] as const;

export type MascotPose = (typeof MASCOT_POSES)[number];

/** The "with-app" picture is wide: he waves with a hand on a phone that shows the app. All others are square. */
export const MASCOT_WITH_APP = { width: 720, height: 600 } as const;

/**
 * The "peek" picture, as parts of its height: where he starts, and where his body is cut. The cut
 * sits on the card's top edge and only his hands hang below it.
 */
export const MASCOT_PEEK = { top: 0.227, edge: 0.505 } as const;
