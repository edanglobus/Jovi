// Spec: agent-os/specs/2026-12-15-0715-offline-moves (saved reads hold addresses and phones:
// product-spec.md 8.6 "minimal phone cache wiped on sign-out", so sign out waits for the wipe)
import { describe, expect, it } from "vitest";
import { createSignOut } from "./sign-out";

describe("sign out", () => {
  it("Given a step that wipes saved data, when the person signs out, then sign out ends only after the wipe", async () => {
    const seen: string[] = [];
    const { signOut, onSignOut } = createSignOut({
      signOut: async () => {
        seen.push("signed out");
      },
    });
    onSignOut(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      seen.push("wiped");
    });

    await signOut();

    expect(seen).toEqual(["signed out", "wiped"]);
  });

  it("Given sign out or one step fails, when the person signs out, then every step still runs", async () => {
    const seen: string[] = [];
    const { signOut, onSignOut } = createSignOut({
      signOut: async () => {
        throw new Error("no network");
      },
    });
    onSignOut(async () => {
      throw new Error("keychain locked");
    });
    onSignOut(async () => {
      seen.push("wiped");
    });

    await expect(signOut()).rejects.toThrow("no network");
    expect(seen).toEqual(["wiped"]);
  });
});
