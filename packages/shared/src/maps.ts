/** The map apps a person can pick (B771), in the order they are asked. */
export const mapApps = ["apple", "google", "waze"] as const;
export type MapApp = (typeof mapApps)[number];

const DIRECTIONS: Record<MapApp, string> = {
  apple: "https://maps.apple.com/?daddr=",
  google: "https://www.google.com/maps/dir/?api=1&destination=",
  waze: "https://waze.com/ul?navigate=yes&q=",
};

/** Directions to an address in one app. A web link: it opens the app, or its page where there is no app. */
export const mapAppUrl = (app: MapApp, address: string): string =>
  `${DIRECTIONS[app]}${encodeURIComponent(address)}`;

/**
 * Directions with no pick: on Android `geo:` makes the phone ask which app. `"web"` is for a page: `geo:`
 * does nothing on a computer and in some chat apps' browsers.
 */
export function directionsUrl(address: string, os: "ios" | "android" | "web"): string {
  if (os === "android") return `geo:0,0?q=${encodeURIComponent(address)}`;
  return mapAppUrl(os === "ios" ? "apple" : "google", address);
}
