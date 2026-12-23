// Spec: agent-os/specs/2026-12-23-1555-bax-character (B546, B547).
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mascotUrl } from "./mascot";

describe("mascotUrl", () => {
  it("Given each picture, then its address is a file the web has", () => {
    for (const picture of ["invite", "face", "face-happy"] as const) {
      const url = mascotUrl("https://app.example.com", picture);

      expect(url).toBe(`https://app.example.com/mascot/${picture}.jpg`);
      const file = new URL(`../../../web/public${new URL(url ?? "").pathname}`, import.meta.url);
      expect(existsSync(file), picture).toBe(true);
    }
  });

  it("Given no real web address, then there is no picture", () => {
    expect(mascotUrl(null, "face")).toBeNull();
  });
});
