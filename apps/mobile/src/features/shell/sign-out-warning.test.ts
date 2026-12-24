// Spec: agent-os/specs/2026-12-18-2000-sign-out-warning (Edan #247: warn with the count, "Stay
// signed in" and "Sign out and drop them"; design me-sign-out-unsent-changes.png) and
// agent-os/specs/2026-12-24-0640-saved-moves-own-id (B578: the phone tidies first)
import { describe, expect, it } from "vitest";
import { createSignOutFlow, type UnsentChanges, type UnsentSource } from "./sign-out-warning";

const none: UnsentChanges = { moves: 0, closes: 0, photos: 0 };

/**
 * A fake phone: what waits, and every sign out and drop in the order they ran. `steps` also has the
 * tidies of the picture files.
 */
function fakePhone(unsent: UnsentChanges, { dropFails = false, tidyFails = false } = {}) {
  const steps: string[] = [];
  const seen: string[] = [];
  const did = (step: string) => {
    steps.push(step);
    seen.push(step);
  };
  const source: UnsentSource = {
    read: async () => unsent,
    drop: async () => {
      did("dropped");
      if (dropFails) throw new Error("keychain locked");
    },
    tidy: async () => {
      steps.push("tidied");
      if (tidyFails) throw new Error("keychain locked");
    },
    // Read by the delete screen only (B324).
    readAll: async () => ({ waiting: unsent, refused: none, broken: false }),
  };
  const flow = createSignOutFlow({
    signOut: async () => did("signed out"),
    source: () => source,
  });
  return { flow, seen, steps };
}

describe("sign-out warning", () => {
  it('Given 2 status moves and 1 close waiting, when the person taps Sign out, then the warning says "3 changes not sent yet" and "2 status moves and 1 closed job are still on this phone. If you sign out now, they are dropped."', async () => {
    const { flow, seen } = fakePhone({ moves: 2, closes: 1, photos: 0 });

    const warning = await flow.start();

    expect(warning?.title).toBe("3 changes not sent yet");
    expect(warning?.body).toBe(
      "2 status moves and 1 closed job are still on this phone. If you sign out now, they are dropped.",
    );
    expect(warning?.stay).toBe("Stay signed in");
    expect(warning?.drop).toBe("Sign out and drop them");
    expect(seen).toEqual([]);
  });

  it('Given one close waiting, when the warning shows, then it says "1 change not sent yet" and "1 closed job is still on this phone. If you sign out now, it is dropped."', async () => {
    const { flow } = fakePhone({ moves: 0, closes: 1, photos: 0 });

    const warning = await flow.start();

    expect(warning?.title).toBe("1 change not sent yet");
    expect(warning?.body).toBe(
      "1 closed job is still on this phone. If you sign out now, it is dropped.",
    );
  });

  it('Given a move and 2 photos waiting, when the warning shows, then the body says "1 status move and 2 photos"', async () => {
    const { flow } = fakePhone({ moves: 1, closes: 0, photos: 2 });

    const warning = await flow.start();

    expect(warning?.title).toBe("3 changes not sent yet");
    expect(warning?.body).toMatch(/^1 status move and 2 photos are still on this phone\./);
  });

  it("Given moves, closes and photos waiting, when the warning shows, then the body names all three", async () => {
    const { flow } = fakePhone({ moves: 2, closes: 1, photos: 1 });

    const warning = await flow.start();

    expect(warning?.body).toMatch(/^2 status moves, 1 closed job and 1 photo are still/);
  });

  // Spec: agent-os/specs/2026-12-24-0040-phone-close-own-id (B573)
  it('Given 1 close waiting and 1 broken entry, when the person taps Sign out, then the warning says "2 changes not sent yet" and "1 closed job and 1 change that can\'t be read are still on this phone. If you sign out now, they are dropped."', async () => {
    const { flow, seen } = fakePhone({ ...none, closes: 1, broken: 1 });

    const warning = await flow.start();

    expect(warning?.title).toBe("2 changes not sent yet");
    expect(warning?.body).toBe(
      "1 closed job and 1 change that can't be read are still on this phone. If you sign out now, they are dropped.",
    );
    expect(seen).toEqual([]);
  });

  it.each([
    [1, "1 change not sent yet", /^1 change that can't be read is still on this phone\./],
    [3, "3 changes not sent yet", /^3 changes that can't be read are still on this phone\./],
  ])(
    "Given only broken entries (%i), when the person taps Sign out, then the warning shows",
    async (broken, title, body) => {
      const { flow, seen } = fakePhone({ ...none, broken });

      const warning = await flow.start();

      expect(warning?.title).toBe(title);
      expect(warning?.body).toMatch(body);
      expect(seen).toEqual([]);
    },
  );

  it("Given nothing waiting, when the person taps Sign out, then they are signed out with no warning", async () => {
    const { flow, seen } = fakePhone(none);

    const warning = await flow.start();

    expect(warning).toBeNull();
    expect(seen).toEqual(["signed out"]);
  });

  it("Given no queue on the phone (signed out of tech-job), when the person taps Sign out, then they are signed out with no warning", async () => {
    const seen: string[] = [];
    const flow = createSignOutFlow({
      signOut: async () => {
        seen.push("signed out");
      },
      source: () => null,
    });

    const warning = await flow.start();

    expect(warning).toBeNull();
    expect(seen).toEqual(["signed out"]);
  });

  it('Given the warning, when the person taps "Stay signed in", then they stay signed in and every change still waits', async () => {
    const { flow, seen } = fakePhone({ moves: 1, closes: 1, photos: 0 });

    await flow.start();
    // Stay only closes the dialog: the flow is not called again.

    expect(seen).toEqual([]);
  });

  it('Given the warning, when the person taps "Sign out and drop them", then the waiting changes leave the phone, and then the person is signed out', async () => {
    const { flow, seen } = fakePhone({ moves: 1, closes: 1, photos: 0 });
    await flow.start();

    await flow.dropAndSignOut();

    expect(seen).toEqual(["dropped", "signed out"]);
  });

  it('Given dropping fails, when the person taps "Sign out and drop them", then they are still signed out', async () => {
    const { flow, seen } = fakePhone({ moves: 0, closes: 1, photos: 0 }, { dropFails: true });
    await flow.start();

    await flow.dropAndSignOut();

    expect(seen).toEqual(["dropped", "signed out"]);
  });
});

// Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B578)
describe("the picture files at sign out", () => {
  it("Given nothing waiting, when the person taps Sign out, then the phone tidies and then signs out", async () => {
    const { flow, steps } = fakePhone(none);

    await flow.start();

    expect(steps).toEqual(["tidied", "signed out"]);
  });

  it('Given the warning, when the person taps "Sign out and drop them", then the changes are dropped, the phone tidies and then signs out', async () => {
    const { flow, steps } = fakePhone({ ...none, photos: 1 });

    await flow.start();
    const whileWarned = [...steps];
    await flow.dropAndSignOut();

    expect(whileWarned).toEqual([]);
    expect(steps).toEqual(["dropped", "tidied", "signed out"]);
  });

  it("Given a tidy that fails, when the person signs out, then they are still signed out", async () => {
    const atOnce = fakePhone(none, { tidyFails: true });
    const dropping = fakePhone({ ...none, closes: 1 }, { tidyFails: true });

    await atOnce.flow.start();
    await dropping.flow.dropAndSignOut();

    expect(atOnce.steps).toEqual(["tidied", "signed out"]);
    expect(dropping.steps).toEqual(["dropped", "tidied", "signed out"]);
  });
});
