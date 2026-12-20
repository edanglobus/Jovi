// Spec: agent-os/specs/2026-12-19-1030-uuidv7-ids (B184, Phone: offline create). No component
// runner: these test `startDraft`, which the New job hook calls with expo-crypto's random bytes.
import { isUuidV7 } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { emptyDraft, startDraft } from "./form";

// The app has no DOM or Node types; vitest runs on Node, which has a global crypto.
const nodeCrypto = (
  globalThis as unknown as { crypto: { getRandomValues<T extends Uint8Array>(array: T): T } }
).crypto;
const randomBytes = (n: number) => nodeCrypto.getRandomValues(new Uint8Array(n));

const V4_JOB = "3f2b8c4e-9a1d-4e6f-8b2a-5c7d9e0f1a2b";

describe("new job draft id", () => {
  it("Given no saved draft, when the new job form opens, then the draft's job id is a UUIDv7", () => {
    const saved = null;

    const draft = startDraft(saved, randomBytes);

    expect(isUuidV7(draft.id)).toBe(true);
    expect(draft).toEqual(emptyDraft(draft.id));
  });

  it("Given a saved draft with a v4 job id, when the new job form opens, then the draft keeps that id", () => {
    const saved = { ...emptyDraft(V4_JOB), phone: "5551234567" };

    const draft = startDraft(saved, randomBytes);

    expect(draft.id).toBe(V4_JOB);
    expect(draft).toEqual(saved);
  });
});
