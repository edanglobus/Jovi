import { type ApiError, apiRoutes, MAX_BODY_BYTES } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "./app";
import { rejectAllTokens, toHonoPath } from "./platform/http";
import { createLogger } from "./platform/logger";
import { createFakeErrorReporter } from "./platform/monitoring";

const app = createApp({
  logger: createLogger("fatal"),
  errorReporter: createFakeErrorReporter(),
  verifyToken: rejectAllTokens,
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

describe("/v1 routes", () => {
  it("Given a too-large body with no sign-in token, when it arrives, then it gets 413 before the token is checked", async () => {
    const big = "a".repeat(MAX_BODY_BYTES + 1);
    const sized = await app.request("/v1/jobs", {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": String(big.length) },
      body: big,
    });
    // No Content-Length: Node sends a string body like this as a stream.
    const streamed = await app.request("/v1/jobs", { method: "POST", body: big });

    for (const response of [sized, streamed]) {
      expect(response.status).toBe(413);
      expect(((await response.json()) as ApiError).error.code).toBe("body_too_large");
    }
  });

  it("Given a /v1 request without a token, when it arrives, then it gets 401 not_signed_in (any /v1 path)", async () => {
    const response = await app.request("/v1/anything");
    const body = (await response.json()) as ApiError;

    expect(response.status).toBe(401);
    expect(body.error.code).toBe("not_signed_in");
  });
});

describe("drift (CI)", () => {
  it("Given the API app, when its routes are listed, then they are exactly the contract routes", () => {
    const withDocs = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: rejectAllTokens,
      docs: true,
    });
    // Middleware shows up as method ALL; only real routes count. Docs routes are not the API.
    const served = new Set(
      withDocs.routes
        .filter((route) => route.method !== "ALL")
        .map((route) => `${route.method} ${route.path}`)
        .filter((route) => !["GET /docs", "GET /openapi.json"].includes(route)),
    );
    const contract = apiRoutes.map(
      (route) => `${route.method.toUpperCase()} ${toHonoPath(route.path)}`,
    );

    expect([...served].sort()).toEqual([...contract].sort());
  });
});
