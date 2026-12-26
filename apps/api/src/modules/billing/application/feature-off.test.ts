// Spec: agent-os/specs/2026-12-25-2350-paid-features/b677.md, "Code rules".
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../app";
import { rejectAllTokens } from "../../../platform/http";
import { createLogger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { featureOff } from "../index";

describe("featureOff", () => {
  it("Given a route that refuses with `featureOff()`, when it is called, then the answer is 403 `feature_off`", async () => {
    const app = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: rejectAllTokens,
    });
    app.get("/only-paid", () => {
      throw featureOff();
    });

    const response = await app.request("/only-paid");

    expect(response.status).toBe(403);
    expect(((await response.json()) as ApiError).error.code).toBe("feature_off");
  });
});
