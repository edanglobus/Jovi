// Spec: agent-os/specs/2026-12-24-0430-clean-text-left (B571), the hand-back reason the phone sends.
import { handBackJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { handBackReason } from "./hand-back";

describe("hand-back reason (B571)", () => {
  it("Given a hand-back reason, correction reason or fix request note with an invisible control character or half an emoji, when the app builds the body, then it is gone, the lines stay and the contract accepts it", () => {
    const reason = handBackReason("other", "Battery\u0007died \ud83d\r\nTow truck");

    expect(reason).toBe("Battery died  \nTow truck");
    const body = { businessId: "0193b6a0-7c00-7000-8000-00000000000a", reason };
    expect(handBackJob.body.safeParse(body).success).toBe(true);
  });

  it("Given a hand-back note or correction reason of control characters only, when it is typed, then it counts as blank; such a fix request note is sent as null", () => {
    const reasons = [
      handBackReason("other", "\u0007\u0001"),
      handBackReason("vehicle", "\u0007\u0001"),
    ];

    expect(reasons).toEqual([null, handBackReason("vehicle", "")]);
  });
});
