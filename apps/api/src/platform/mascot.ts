// The mascot in what the API sends: emails and phone notices to a business's own people, never to
// its customers. The one place that knows his files; scripts/brand-mascot.mjs draws them into the
// web's public folder. New look: design/brand/README.md.

/** The files in apps/web/public/mascot. */
const files = {
  invite: "invite.jpg",
  face: "face.jpg",
  "face-happy": "face-happy.jpg",
} as const;

export type MascotPicture = keyof typeof files;

/** The picture's public address; null with no real web address (a local run). */
export const mascotUrl = (webAddress: string | null, picture: MascotPicture): string | null =>
  webAddress === null ? null : `${webAddress}/mascot/${files[picture]}`;
