import { describe, expect, it } from "vitest";
import { z } from "zod";
import { notificationCategories, notificationSwitches } from "./messaging";
import { buildOpenApi } from "./openapi";
import { defineRoute } from "./route";
import { apiRoutes } from "./routes";

const closeJob = defineRoute({
  id: "closeJob",
  method: "post",
  path: "/v1/jobs/{jobId}/close",
  tag: "jobs",
  summary: "Close a job",
  access: "job.close",
  idempotent: true,
  params: z.object({ jobId: z.uuid() }),
  body: z.object({ amountCents: z.int() }),
  response: { status: 201, schema: z.object({ id: z.uuid() }) },
  errors: [{ status: 409, code: "job_already_closed", when: "The job is closed already" }],
});

// biome-ignore lint/suspicious/noExplicitAny: walking a plain JSON document in a test
type Json = any;
const op = (doc: Json, path: string, method: string): Json => doc.paths[path][method];

describe("OpenAPI document", () => {
  it("Given the contract, when the document is built, then it is OpenAPI 3.1 with every route, its schemas and its status", () => {
    const doc: Json = buildOpenApi([...apiRoutes, closeJob]);
    const close = op(doc, "/v1/jobs/{jobId}/close", "post");

    expect(doc.openapi).toBe("3.1.1");
    expect(op(doc, "/health", "get").operationId).toBe("getHealth");
    expect(close.operationId).toBe("closeJob");
    expect(close.parameters).toContainEqual({
      name: "jobId",
      in: "path",
      required: true,
      schema: expect.objectContaining({ type: "string", format: "uuid" }),
    });
    expect(close.requestBody.content["application/json"].schema.properties.amountCents.type).toBe(
      "integer",
    );
    expect(close.responses["201"].content["application/json"].schema.required).toEqual(["id"]);
  });

  it("Given a route that needs a permission, when the document is built, then it needs a bearer token and lists 401, 403 and 503 with their codes", () => {
    const doc: Json = buildOpenApi([...apiRoutes, closeJob]);
    const close = op(doc, "/v1/jobs/{jobId}/close", "post");

    expect(close.security).toEqual([{ bearer: [] }]);
    expect(close["x-permission"]).toBe("job.close");
    expect(close.responses["401"].description).toContain("not_signed_in");
    expect(close.responses["401"].description).toContain("token_invalid");
    expect(close.responses["403"].description).toContain("permission_denied");
    expect(close.responses["403"].description).toContain("no_business");
    expect(close.responses["503"].description).toContain("auth_unavailable");
    expect(close.responses["503"].description).toContain("database_busy");
    expect(op(doc, "/health", "get").security).toEqual([]);
    expect(op(doc, "/health", "get").responses["401"]).toBeUndefined();
  });

  // B435. Spec: agent-os/specs/2026-12-23-0032-tech-adds-job
  it("Given a route that takes any one of several permissions, when the document is built, then it names them all", () => {
    const either = defineRoute({ ...closeJob, access: ["job.create", "job.add_own"] });

    const close = op(buildOpenApi([either]), "/v1/jobs/{jobId}/close", "post");

    expect(close.security).toEqual([{ bearer: [] }]);
    expect(close["x-permission"]).toEqual(["job.create", "job.add_own"]);
    expect(close.responses["403"].description).toContain(
      "The caller lacks job.create or job.add_own",
    );
  });

  it("Given a money route, when the document is built, then it requires an Idempotency-Key header", () => {
    const close = op(buildOpenApi([closeJob]), "/v1/jobs/{jobId}/close", "post");

    expect(close.parameters).toContainEqual(
      expect.objectContaining({ name: "Idempotency-Key", in: "header", required: true }),
    );
    expect(close.responses["400"].description).toContain("idempotency_key_required");
    expect(close.responses["409"].description).toContain("idempotency_key_reused");
  });

  it("Given a route whose key is optional (B698), when the document is built, then the header is there and not required", () => {
    const optional = defineRoute({ ...closeJob, idempotent: "optional" });

    const close = op(buildOpenApi([optional]), "/v1/jobs/{jobId}/close", "post");

    expect(close.parameters).toContainEqual(
      expect.objectContaining({ name: "Idempotency-Key", in: "header", required: false }),
    );
    expect(close.responses["400"].description).toContain(
      "idempotency_key_required: The Idempotency-Key header is not a UUID",
    );
  });

  it("Given a route with its own error codes, when the document is built, then they are listed under their status", () => {
    const close = op(buildOpenApi([closeJob]), "/v1/jobs/{jobId}/close", "post");

    expect(close.responses["409"].description).toContain(
      "job_already_closed: The job is closed already",
    );
    expect(close.responses["409"].content["application/json"].schema).toEqual({
      $ref: "#/components/schemas/ApiError",
    });
  });

  it("Given a route with a body schema, when the document is built, then it lists 413 body_too_large, and a route without a body does not", () => {
    const doc: Json = buildOpenApi([...apiRoutes, closeJob]);

    expect(op(doc, "/v1/jobs/{jobId}/close", "post").responses["413"].description).toContain(
      "body_too_large",
    );
    expect(op(doc, "/health", "get").responses["413"]).toBeUndefined();
  });
});

// Spec: agent-os/specs/2026-12-15-1948-shared-rate-limits (acceptance "Broad cap", the contract).
describe("broad rate cap in the contract (B178)", () => {
  it("Given the contract, when any /v1 or /auth route's errors are read, then 429 rate_limited is listed exactly once; /health does not list it", () => {
    const doc: Json = buildOpenApi([...apiRoutes, closeJob]);
    const operations = Object.entries(doc.paths as Record<string, Record<string, Json>>).flatMap(
      ([path, methods]) =>
        Object.entries(methods).map(([method, operation]) => ({ path, method, operation })),
    );
    const timesListed = (operation: Json) =>
      String(operation.responses["429"]?.description ?? "")
        .split("\n\n")
        .filter((line) => line.startsWith("rate_limited:")).length;

    const capped = operations.filter(
      ({ path }) => path.startsWith("/v1/") || path.startsWith("/auth/"),
    );
    const wrong = capped
      .filter(({ operation }) => timesListed(operation) !== 1)
      .map(({ path, method, operation }) => `${method} ${path}: ${timesListed(operation)}`);

    expect(capped.length).toBeGreaterThan(0);
    expect(wrong).toEqual([]);
    expect(op(doc, "/health", "get").responses["429"]).toBeUndefined();
  });
});

// Spec: agent-os/specs/2026-12-19-0200-cheap-reads (B179).
describe("revalidate in the OpenAPI document (B179)", () => {
  it("Given the OpenAPI document, when it is built, then exactly those five (B298 adds `listJobTypePercents`, B148 `getBusinessLogo`) list `If-None-Match` and a 304 answer", () => {
    const doc: Json = buildOpenApi(apiRoutes);
    const operations = Object.entries(doc.paths as Record<string, Record<string, Json>>).flatMap(
      ([, methods]) => Object.values(methods),
    );
    const listsHeader = (operation: Json) =>
      (operation.parameters ?? []).some(
        (parameter: Json) => parameter.in === "header" && parameter.name === "If-None-Match",
      );
    const revalidating = operations.filter(
      (operation) => listsHeader(operation) && operation.responses["304"] !== undefined,
    );
    const withEither = operations.filter(
      (operation) => listsHeader(operation) || operation.responses["304"] !== undefined,
    );

    expect(revalidating.map((operation) => operation.operationId).sort()).toEqual([
      "getBusinessDetails",
      "getBusinessLogo",
      "listJobTypePercents",
      "listJobTypes",
      "listMembers",
    ]);
    expect(withEither).toHaveLength(5);
  });
});

// B511. Spec: agent-os/specs/2026-12-23-1150-unknown-notice
describe("OpenAPI notice categories (B511)", () => {
  const answerOf = (path: string, method: string): Json =>
    op(buildOpenApi(apiRoutes) as Json, path, method).responses["200"].content["application/json"]
      .schema.properties;

  it('Given the OpenAPI document, when a notice\'s `category` is read in `listNotifications` and `readNotification`, then its enum is exactly `notificationCategories`, without `"unknown"`, and its description says newer kinds may be added', () => {
    const categories = [
      answerOf("/v1/notifications", "get").items.items.properties.category,
      answerOf("/v1/notifications/{notificationId}/read", "post").notification.properties.category,
    ];

    for (const category of categories) {
      expect(category.enum).toEqual(notificationCategories);
      expect(category.description).toMatch(/newer kinds may be added/i);
    }
  });

  it("Given the OpenAPI document, when a setting's `category` is read, then its enum is exactly `notificationSwitches` (guard)", () => {
    const { settings } = answerOf("/v1/notification-settings", "get");

    expect(settings.items.properties.category.enum).toEqual(notificationSwitches);
  });
});

// B844. Spec: agent-os/specs/2026-12-27-0230-lost-database
describe("a lost database in the contract (B844)", () => {
  it("Given the document, then every `/v1` and `/auth` route lists 503 `internal_error`, whose words say a write may be saved and to send the same `Idempotency-Key`; `/health` does not", () => {
    const doc: Json = buildOpenApi([...apiRoutes, closeJob]);
    const linesOf = (operation: Json) =>
      String(operation.responses["503"]?.description ?? "")
        .split("\n\n")
        .filter((line) => line.startsWith("internal_error:"));
    const tellsIt = ([line = "", ...more]: string[]) =>
      more.length === 0 &&
      /\bmay (be|have been) saved\b/i.test(line) &&
      /\bsame `?Idempotency-Key\b/.test(line);

    const operations = Object.entries(doc.paths as Record<string, Record<string, Json>>)
      .filter(([path]) => path.startsWith("/v1/") || path.startsWith("/auth/"))
      .flatMap(([path, methods]) =>
        Object.entries(methods).map(([method, operation]) => ({
          name: `${method} ${path}`,
          lines: linesOf(operation),
        })),
      );
    const wrong = operations.filter(({ lines }) => !tellsIt(lines)).map(({ name }) => name);

    expect(operations.length).toBeGreaterThan(0);
    expect(wrong).toEqual([]);
    expect(linesOf(op(doc, "/health", "get"))).toEqual([]);
  });
});
