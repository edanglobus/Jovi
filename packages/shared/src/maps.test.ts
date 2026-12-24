// Spec: agent-os/specs/2026-12-24-0400-phone-customers-v4 (B507), "Shared parts".
import { describe, expect, it } from "vitest";
import * as shared from "./index";

describe("directionsUrl", () => {
  it("Given `directionsUrl` in `@jovi/shared`, then a tech's job opens the same address as before on both phones", () => {
    const { directionsUrl } = shared as unknown as {
      directionsUrl?: (address: string, os: "ios" | "android") => string;
    };

    const urls = (["ios", "android"] as const).map((os) =>
      directionsUrl?.("412 7th Ave, Brooklyn", os),
    );

    expect(urls).toEqual([
      "https://maps.apple.com/?daddr=412%207th%20Ave%2C%20Brooklyn",
      "geo:0,0?q=412%207th%20Ave%2C%20Brooklyn",
    ]);
  });
});
