// Where the web keeps this browser's device id (B262): localStorage. The only other
// value there is the look (`features/appearance`, B672). It must outlive the tab so the API knows the browser again; it is no secret.

/** The storage shape `createDeviceId` takes. Reads the global at call time so tests can stub it. */
export const deviceStorage = {
  getItem: (key: string): string | null => globalThis.localStorage.getItem(key),
  setItem: (key: string, value: string): void => globalThis.localStorage.setItem(key, value),
};

export type DeviceStorage = Pick<Storage, "getItem" | "setItem">;
