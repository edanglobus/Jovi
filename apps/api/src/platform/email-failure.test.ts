// The outbox retry rule for an email provider's failure, shared by every email listener.
import { describe, expect, it } from "vitest";
import { emailFailReason, notRetriedReason } from "./email-failure";

describe("notRetriedReason", () => {
  it("given a rejected or not_allowed failure, then it names the reason (no retry); unavailable or any other error is undefined (retry)", () => {
    expect(notRetriedReason({ reason: "rejected" })).toBe("rejected");
    expect(notRetriedReason({ reason: "not_allowed" })).toBe("not_allowed");
    expect(notRetriedReason({ reason: "unavailable" })).toBeUndefined();
    expect(notRetriedReason(new Error("boom"))).toBeUndefined();
    expect(notRetriedReason(null)).toBeUndefined();
  });
});

// Spec: agent-os/specs/2026-12-23-2047-links-out-of-logs
describe("emailFailReason", () => {
  it.each(["rejected", "not_allowed", "unavailable"])(
    "Given an email port failure with reason %s, when its safe reason is read, then it is that reason",
    (reason) => {
      expect(emailFailReason({ reason })).toBe(reason);
    },
  );

  it.each([
    ["a plain error", new Error("mailbox sam@example.com refused")],
    ["a reason we don't know", { reason: "mailbox sam@example.com refused" }],
    ["a reason that is not text", { reason: ["rejected"] }],
    ["text", "rejected"],
    ["null", null],
    ["nothing", undefined],
  ])(
    "Given a failure that is not from the email port (%s), when its safe reason is read, then it is `failed`",
    (_what, error) => {
      expect(emailFailReason(error)).toBe("failed");
    },
  );
});
