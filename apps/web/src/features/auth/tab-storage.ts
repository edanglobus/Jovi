// Where supabase-js keeps the session on the web: this tab's sessionStorage only (B96 security
// note). A reload in the same tab keeps the owner signed in; a closed or new tab asks again.
// Never localStorage: a closed browser on a lost laptop holds no session. localStorage has
// only the device id (`device-storage.ts`, B276) and the look (`features/appearance`, B672), no secrets.

/** The storage shape supabase-js takes. Reads the global at call time so tests can stub it. */
export const tabStorage = {
  getItem: (key: string): string | null => globalThis.sessionStorage.getItem(key),
  setItem: (key: string, value: string): void => globalThis.sessionStorage.setItem(key, value),
  removeItem: (key: string): void => globalThis.sessionStorage.removeItem(key),
};
