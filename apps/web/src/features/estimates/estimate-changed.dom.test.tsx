// Spec: agent-os/specs/2026-12-23-0320-estimate-changed-check (B486), "Web estimate page".
// The page on a test router with the real AuthGate; markup assumed in test/estimate-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  button,
  check,
  estimate,
  inCheck,
  newest,
  offlineFailure,
  open,
  press,
  reads,
  real,
  savedByAnother,
  sentTo,
  server,
  setUp,
  shown,
  tearDown,
  type,
  values,
  words,
} from "../../../test/estimate-page.fake";
import { EstimatePage } from ".";

vi.mock("../../api", async () => (await import("../../../test/estimate-page.fake")).fakeApi);
vi.mock(
  "../auth/hooks/use-session",
  async () => (await import("../../../test/estimate-session.fake")).fakeSession,
);

beforeEach(setUp);
afterEach(tearDown);

const draft = async () => {
  server.estimates = [estimate()];
  server.answers = {};
  server.sent = [];
  await open(EstimatePage);
};
const seenAts = (id: string) => sentTo(id).map((one) => one.body?.updatedAt);

describe("saves and sends hold what the person saw", () => {
  it("Given a draft with typed changes, when it is saved, then editEstimate holds the updatedAt of the estimate the text started from; the next save holds the updatedAt that save answered", async () => {
    await draft();
    const openedAt = newest().updatedAt;
    await type("note", "First words");

    await press(button("Save draft"));
    const savedAt = newest().updatedAt;
    await type("note", "Next words");
    await press(button("Save draft"));

    expect(savedAt).not.toBe(openedAt);
    expect(seenAts("editEstimate")).toEqual([openedAt, savedAt]);
    expect(newest().note).toBe("Next words");
  });

  it("Given the check to mark it as sent is confirmed, when it is sent, then sendEstimate holds the updatedAt of the estimate that the check showed", async () => {
    for (const typedFirst of [false, true]) {
      await draft();
      if (typedFirst) await type("price", "50");
      await press(button("Send by email"));
      expect(words(check())).toContain(typedFirst ? "$480.63" : "$469.81");
      const shownAt = newest().updatedAt;

      await press(inCheck("Confirm"));

      expect(sentTo("sendEstimate").map((one) => one.body)).toEqual([
        { businessId: A, updatedAt: shownAt },
      ]);
      expect(newest().status).toBe("sent");
    }
  });
});

describe("saved by another person between the read and the write", () => {
  it("Given another person saves between the page's own read and its write, when a save answers 409 estimate_changed, then the typed text stays, a banner says it changed since it was opened, and Show the saved one loads it", async () => {
    for (const action of ["Save draft", "Send by email"]) {
      await draft();
      await type("note", "My words");
      server.answers.editEstimate = (input) => {
        savedByAnother();
        return real("editEstimate", input);
      };

      await press(button(action));

      expect(sentTo("editEstimate")).toHaveLength(1);
      expect(shown()).toMatch(/changed since you opened it/i);
      expect(check()).toBeNull();
      expect(values("note")).toEqual(["My words"]);
      await press(button("Show the saved one"));
      expect(values("text")).toEqual(["Their line"]);
      expect(values("note")).toEqual(["Old locks taken away."]);
      expect(sentTo("editEstimate")).toHaveLength(1);
    }
  });

  it("Given the same, when a send answers 409 estimate_changed, then the check closes, the estimate is read again and a banner says it changed; nothing is sent by itself", async () => {
    await draft();
    await press(button("Send by email"));
    let readsBefore = Number.POSITIVE_INFINITY;
    server.answers.sendEstimate = (input) => {
      savedByAnother();
      readsBefore = reads();
      return real("sendEstimate", input);
    };

    await press(inCheck("Confirm"));

    expect(newest().status).toBe("draft");
    expect(check()).toBeNull();
    expect(reads()).toBeGreaterThan(readsBefore);
    expect(values("text")).toEqual(["Their line"]);
    expect(shown()).toMatch(/this estimate changed/i);
    expect(sentTo("sendEstimate")).toHaveLength(1);
  });
});

describe("tried again", () => {
  it("Given a save that landed and whose answer got lost, when the owner presses Try again, then it counts as saved and no banner says it changed", async () => {
    await draft();
    const openedAt = newest().updatedAt;
    await type("note", "My words");
    server.answers.editEstimate = (input) => {
      real("editEstimate", input);
      return offlineFailure();
    };
    await press(button("Save draft"));
    const landedAt = newest().updatedAt;
    server.answers = {};

    await press(button("Try again"));

    expect(sentTo("editEstimate")).toHaveLength(1);
    expect(shown()).not.toMatch(/changed since|this estimate changed/i);
    expect(button("Save draft")?.disabled).toBe(true);
    // Saved for real: the next save starts from the one that landed.
    await type("note", "Next words");
    await press(button("Save draft"));
    expect(seenAts("editEstimate")).toEqual([openedAt, landedAt]);
    expect(newest().note).toBe("Next words");
  });

  it("Given a save whose answer got lost and that lands after Try again read the estimate, when Try again is refused with estimate_changed, then it counts as saved and no banner says it changed", async () => {
    await draft();
    await type("note", "My words");
    server.answers.editEstimate = offlineFailure;
    await press(button("Save draft"));
    server.answers.editEstimate = (input) => {
      real("editEstimate", input);
      return real("editEstimate", input);
    };

    await press(button("Try again"));

    expect(sentTo("editEstimate")).toHaveLength(2);
    expect(newest().note).toBe("My words");
    expect(shown()).not.toMatch(/changed since|this estimate changed/i);
    expect(button("Save draft")?.disabled).toBe(true);
    const landedAt = newest().updatedAt;
    server.answers = {};
    await type("note", "Next words");
    await press(button("Save draft"));
    expect(seenAts("editEstimate").at(-1)).toBe(landedAt);
    expect(newest().note).toBe("Next words");
  });

  it("Given a send that failed with no answer and a draft saved since, when it is sent again from a new check, then it has a new Idempotency-Key; Confirm again in the same check uses the same key", async () => {
    await draft();
    server.answers.sendEstimate = offlineFailure;
    await press(button("Send by email"));
    await press(inCheck("Confirm"));
    await press(inCheck("Confirm"));
    await press(inCheck("Cancel"));
    await type("note", "Saved since");
    await press(button("Save draft"));
    server.answers = {};

    await press(button("Send by email"));
    await press(inCheck("Confirm"));

    const [first, sameCheck, newCheck, ...more] = sentTo("sendEstimate").map(
      (one) => one.idempotencyKey,
    );
    expect(first).toBeTruthy();
    expect(sameCheck).toBe(first);
    expect(newCheck).toBeTruthy();
    expect(newCheck).not.toBe(first);
    expect(more).toEqual([]);
    expect(newest().status).toBe("sent");
  });
});
