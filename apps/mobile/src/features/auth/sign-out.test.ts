// Spec: agent-os/specs/2026-12-15-0715-offline-moves (saved reads hold addresses and phones:
// product-spec.md 8.6 "minimal phone cache wiped on sign-out", so sign out waits for the wipe)
import { describe, expect, it, vi } from "vitest";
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

  // Spec: agent-os/specs/2026-12-22-0900-phone-push-signup (removePushToken needs the session)
  it("Given a before-sign-out step and a wipe step, when the person signs out, then the before step runs while the session is still signed in and the wipe after it", async () => {
    const seen: string[] = [];
    let signedIn = true;
    const { signOut, onSignOut, onBeforeSignOut } = createSignOut({
      signOut: async () => {
        signedIn = false;
        seen.push("signed out");
      },
    });
    onSignOut(async () => {
      seen.push(`wiped, signed in: ${signedIn}`);
    });
    onBeforeSignOut(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      seen.push(`before, signed in: ${signedIn}`);
    });

    await signOut();

    expect(seen).toEqual(["before, signed in: true", "signed out", "wiped, signed in: false"]);
  });

  it("Given a before-sign-out step that fails, when the person signs out, then they are still signed out and the wipes still run", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const seen: string[] = [];
    const { signOut, onSignOut, onBeforeSignOut } = createSignOut({
      signOut: async () => {
        seen.push("signed out");
      },
    });
    onBeforeSignOut(async () => {
      throw new TypeError("no network");
    });
    onSignOut(async () => {
      seen.push("wiped");
    });

    await signOut();

    expect(seen).toEqual(["signed out", "wiped"]);
    // Said, not silent: a fixed line and the error's name only.
    expect(warn.mock.calls).toEqual([["before sign out step failed", "TypeError"]]);
    warn.mockRestore();
  });
});
