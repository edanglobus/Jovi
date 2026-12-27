import { type ApiError, apiRoutes, buildOpenApi, MAX_BODY_BYTES } from "@jovi/shared";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { createLogger } from "../logger";
import { createFakeErrorReporter } from "../monitoring";
import { limitBody } from "./body-limit";
import { type AppEnv, createErrorHandler, requestContext } from "./index";

function setup() {
  let ran = 0;
  const app = new Hono<AppEnv>();
  app.use(requestContext(createLogger("fatal")));
  app.onError(createErrorHandler(createFakeErrorReporter()));
  app.use("/v1/*", limitBody());
  app.post("/v1/echo", async (c) => {
    ran += 1;
    const text = await c.req.text();
    return c.json({ bytes: text.length });
  });
  return { app, ran: () => ran };
}

/** A body sent in chunks with no Content-Length, like a chunked upload. */
function streamOf(bytes: number): ReadableStream<Uint8Array> {
  const chunk = new Uint8Array(16 * 1024).fill(97);
  let sent = 0;
  return new ReadableStream({
    pull(controller) {
      if (sent >= bytes) return controller.close();
      const size = Math.min(chunk.length, bytes - sent);
      controller.enqueue(chunk.subarray(0, size));
      sent += size;
    },
  });
}

describe("body limit", () => {
  it("is 256 KiB, the size the contract tells callers", () => {
    expect(MAX_BODY_BYTES).toBe(256 * 1024);
    const withBody = apiRoutes.find((route) => "body" in route && route.body);
    const doc = JSON.stringify(buildOpenApi(withBody ? [withBody] : []));
    expect(doc).toContain(`body_too_large: The body is over ${MAX_BODY_BYTES / 1024} KiB`);
  });

  it("Given a route that takes a file, then only that path has the bigger limit, and it holds without a Content-Length too (B855)", async () => {
    const app = new Hono<AppEnv>();
    app.use(requestContext(createLogger("fatal")));
    app.onError(createErrorHandler(createFakeErrorReporter()));
    app.use("/v1/*", limitBody({ except: ["/v1/file"] }));
    app.use("/v1/file", limitBody({ maxSize: MAX_BODY_BYTES * 2 }));
    app.post("/v1/*", async (c) => c.json({ bytes: (await c.req.text()).length }));
    const send = async (path: string, bytes: number) => {
      const init = { method: "POST", body: streamOf(bytes), duplex: "half" } as RequestInit;
      return (await app.request(path, init)).status;
    };

    expect(await send("/v1/file", MAX_BODY_BYTES + 1)).toBe(200);
    expect(await send("/v1/file", MAX_BODY_BYTES * 2 + 1)).toBe(413);
    expect(await send("/v1/file/more", MAX_BODY_BYTES + 1)).toBe(413);
    expect(await send("/v1/jobs", MAX_BODY_BYTES + 1)).toBe(413);
  });

  it("Given a /v1 request whose Content-Length is over 256 KiB, when it arrives, then it gets 413 body_too_large with a requestId, and the route never runs", async () => {
    const { app, ran } = setup();
    const response = await app.request("/v1/echo", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "content-length": String(MAX_BODY_BYTES + 1),
      },
      body: "a".repeat(MAX_BODY_BYTES + 1),
    });
    const body = (await response.json()) as ApiError;

    expect(response.status).toBe(413);
    expect(body.error.code).toBe("body_too_large");
    expect(body.error.message).toBe("The request is too large");
    expect(body.error.requestId).toBe(response.headers.get("x-request-id"));
    expect(ran()).toBe(0);
  });

  it("Given a /v1 request with no Content-Length whose streamed body grows over 256 KiB, when it arrives, then it gets 413 and the route never runs", async () => {
    const { app, ran } = setup();
    const response = await app.request(
      new Request("http://localhost/v1/echo", {
        method: "POST",
        body: streamOf(MAX_BODY_BYTES + 1),
        // Node needs this to send a stream body
        duplex: "half",
      }),
    );

    expect(response.status).toBe(413);
    expect(((await response.json()) as ApiError).error.code).toBe("body_too_large");
    expect(ran()).toBe(0);
  });

  it("Given a /v1 request with a body of exactly 256 KiB, when it arrives, then the route runs as usual", async () => {
    const { app, ran } = setup();
    for (const headers of [{}, { "content-length": String(MAX_BODY_BYTES) }]) {
      const response = await app.request("/v1/echo", {
        method: "POST",
        headers,
        body: "a".repeat(MAX_BODY_BYTES),
      });

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ bytes: MAX_BODY_BYTES });
    }
    expect(ran()).toBe(2);
  });
});
