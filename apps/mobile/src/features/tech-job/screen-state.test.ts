// Spec: agent-os/specs/2026-12-14-1520-tech-job-screens (screen states)
import { describe, expect, it } from "vitest";
import { screenState } from "./screen-state";

describe("screenState", () => {
  it("Given the offer or job is loading, when its screen opens, then it shows loading", () => {
    expect(screenState({ isPending: true, hasData: false, errorCode: null })).toBe("loading");
  });

  it("Given the phone is offline, when the screen opens, then it shows the offline state", () => {
    const state = screenState({
      isPending: false,
      hasData: false,
      errorCode: "service_unavailable",
    });
    expect(state).toBe("offline");
  });

  it("Given the load failed another way, when the screen opens, then it shows retry", () => {
    expect(screenState({ isPending: false, hasData: false, errorCode: "internal_error" })).toBe(
      "failed",
    );
    expect(screenState({ isPending: false, hasData: false, errorCode: null })).toBe("failed");
  });

  it("Given the data came, when the screen opens, then it is ready", () => {
    expect(screenState({ isPending: false, hasData: true, errorCode: null })).toBe("ready");
  });

  it("Given a refetch answered 404 while old data is still held, when the screen shows, then it is gone and the old data is not shown", () => {
    expect(screenState({ isPending: false, hasData: true, errorCode: "not_found" })).toBe("gone");
  });

  it("Given a refetch answered 403 (tech disabled) while old data is held, when the screen shows, then it is gone", () => {
    expect(screenState({ isPending: false, hasData: true, errorCode: "permission_denied" })).toBe(
      "gone",
    );
  });

  it("Given a refetch answered 403 no_business (removed from the only business) while old data is held, when the screen shows, then it is gone", () => {
    expect(screenState({ isPending: false, hasData: true, errorCode: "no_business" })).toBe("gone");
  });

  it("Given a refetch failed offline while data is held, when the screen shows, then the held job stays", () => {
    expect(screenState({ isPending: false, hasData: true, errorCode: "service_unavailable" })).toBe(
      "ready",
    );
  });

  // Spec: agent-os/specs/2026-12-23-0005-tech-job-details (B369). The page draws rows only when ready.
  it('Given a job that is no longer the tech\'s (404), when its page is read again, then it shows "gone" and no rows, even with held data', () => {
    const whileReading = screenState({ isPending: false, hasData: true, errorCode: null });

    const afterRead = screenState({ isPending: false, hasData: true, errorCode: "not_found" });

    expect(whileReading).toBe("ready");
    expect(afterRead).toBe("gone");
  });
});
