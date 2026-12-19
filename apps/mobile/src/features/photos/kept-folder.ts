// Kept photos (B171) live in the person's own folder, named `<attachment id>.jpg`. The action
// list saves only that name: iOS may move the documents folder on an app update or restore, so
// the uri is built from the folder at send or delete time. A round checks before it PUTs or
// deletes: never another file on the phone. Spec: agent-os/specs/2026-12-15-1510-photo-shrink

// Right in the folder: no "/" so no sub folder and no step up.
const keptName = /^[A-Za-z0-9-]+\.jpg$/;

const withSlash = (folderUri: string) => (folderUri.endsWith("/") ? folderUri : `${folderUri}/`);

/** The kept file's name for an attachment. */
export const keptPhotoName = (attachmentId: string) => `${attachmentId}.jpg`;

export function isKeptPhotoUri(uri: string, folderUri: string): boolean {
  const folder = withSlash(folderUri);
  return uri.startsWith(folder) && keptName.test(uri.slice(folder.length));
}

/** The uri of a kept photo in the person's folder now, or null for a name that is not one. */
export function keptPhotoUri(name: string, folderUri: string): string | null {
  return keptName.test(name) ? `${withSlash(folderUri)}${name}` : null;
}

/** An older build saved the whole uri: only its own `<id>.jpg` name is kept from it. */
export function nameFromOldUri(uri: string, attachmentId: string): string | null {
  const name = keptPhotoName(attachmentId);
  return uri.endsWith(`/${name}`) ? name : null;
}
