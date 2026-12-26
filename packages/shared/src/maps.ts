/**
 * Opens the phone's own maps app (no vendor SDK until the Maps key, B82). `"web"` is for a page: `geo:`
 * does nothing on a computer and in some chat apps' browsers.
 */
export function directionsUrl(address: string, os: "ios" | "android" | "web"): string {
  const place = encodeURIComponent(address);
  if (os === "web") return `https://www.google.com/maps/dir/?api=1&destination=${place}`;
  return os === "ios" ? `https://maps.apple.com/?daddr=${place}` : `geo:0,0?q=${place}`;
}
