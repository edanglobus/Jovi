import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "./app";
import { createLogger } from "./platform/logger";
import { createFakeErrorReporter } from "./platform/monitoring";

const app = createApp({
  logger: createLogger("fatal"),
  errorReporter: createFakeErrorReporter(),
});

describe("GET /health", () => {
  it("returns ok", async () => {
    const response = await app.request("/health");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });
});

describe("unknown route", () => {
  it("returns the standard not_found error with a request id", async () => {
    const response = await app.request("/nope");
    const body = (await response.json()) as ApiError;

    expect(response.status).toBe(404);
    expect(body.error.code).toBe("not_found");
    expect(body.error.requestId).toBe(response.headers.get("x-request-id"));
  });
});
