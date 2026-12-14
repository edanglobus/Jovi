import { describe, expect, it } from "vitest";
import { z } from "zod";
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

  it("Given a money route, when the document is built, then it requires an Idempotency-Key header", () => {
    const close = op(buildOpenApi([closeJob]), "/v1/jobs/{jobId}/close", "post");

    expect(close.parameters).toContainEqual(
      expect.objectContaining({ name: "Idempotency-Key", in: "header", required: true }),
    );
    expect(close.responses["400"].description).toContain("idempotency_key_required");
    expect(close.responses["409"].description).toContain("idempotency_key_reused");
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
