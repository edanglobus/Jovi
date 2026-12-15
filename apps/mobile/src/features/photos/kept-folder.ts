// Is a saved file uri one of the person's own kept photos (B171)? The action list is read back
// from storage, so a round checks before it PUTs or deletes: never another file on the phone.
// Spec: agent-os/specs/2026-12-15-1510-photo-shrink

// Kept photos are named `<attachment id>.jpg` (prepare-photo), right in the folder.
const keptName = /^[A-Za-z0-9-]+\.jpg$/;

export function isKeptPhotoUri(uri: string, folderUri: string): boolean {
  const folder = folderUri.endsWith("/") ? folderUri : `${folderUri}/`;
  return uri.startsWith(folder) && keptName.test(uri.slice(folder.length));
}
