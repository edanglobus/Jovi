/** Opens the phone's own maps app (no vendor SDK until the Maps key, B82). */
export function directionsUrl(address: string, os: "ios" | "android"): string {
  const place = encodeURIComponent(address);
  return os === "ios" ? `https://maps.apple.com/?daddr=${place}` : `geo:0,0?q=${place}`;
}
