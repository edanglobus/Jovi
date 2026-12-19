// Spec: agent-os/specs/2026-12-14-1150-create-job-screen (screen states: loading, retry, offline)
import { describe, expect, it } from "vitest";
import { ApiFailure, isOffline, valueOrThrow } from "./api-error";

describe("valueOrThrow", () => {
  it("Given an answer, when read, then its value comes back", () => {
    expect(valueOrThrow({ ok: true, value: 7 })).toBe(7);
  });

  it("Given a failure, when read, then it throws ApiFailure with the error code", () => {
    const failed = { ok: false as const, error: { code: "not_found", message: "Gone" } };
    expect(() => valueOrThrow(failed)).toThrow(ApiFailure);
    expect(() => valueOrThrow(failed)).toThrow("not_found");
  });
});

describe("isOffline", () => {
  it("Given nothing reached the API, when the screen asks, then it shows the offline state", () => {
    expect(isOffline(new ApiFailure("service_unavailable"))).toBe(true);
  });

  it("Given the API answered with an error, or a plain error, when asked, then it shows the retry state", () => {
    expect(isOffline(new ApiFailure("internal_error"))).toBe(false);
    expect(isOffline(new Error("service_unavailable"))).toBe(false);
  });
});
