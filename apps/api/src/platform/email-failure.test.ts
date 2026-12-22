// The outbox retry rule for an email provider's failure, shared by every email listener.
import { describe, expect, it } from "vitest";
import { notRetriedReason } from "./email-failure";

describe("notRetriedReason", () => {
  it("given a rejected or not_allowed failure, then it names the reason (no retry); unavailable or any other error is undefined (retry)", () => {
    expect(notRetriedReason({ reason: "rejected" })).toBe("rejected");
    expect(notRetriedReason({ reason: "not_allowed" })).toBe("not_allowed");
    expect(notRetriedReason({ reason: "unavailable" })).toBeUndefined();
    expect(notRetriedReason(new Error("boom"))).toBeUndefined();
    expect(notRetriedReason(null)).toBeUndefined();
  });
});
