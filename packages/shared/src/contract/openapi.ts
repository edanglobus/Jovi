// Turns the contract into an OpenAPI 3.1 document (committed as apps/api/openapi.yaml).
import { z } from "zod";
import { apiErrorSchema } from "../errors";
import { MAX_BODY_BYTES, type RouteContract, type RouteError } from "./route";

type JsonSchema = Record<string, unknown>;
type Io = "input" | "output";

const ERROR_REF = { $ref: "#/components/schemas/ApiError" };

function toSchema(schema: z.ZodType, io: Io): JsonSchema {
  const { $schema: _, ...rest } = z.toJSONSchema(schema, { io, unrepresentable: "any" });
  return rest;
}

function toParameters(where: "path" | "query", schema: z.ZodObject | undefined): Parameter[] {
  if (!schema) return [];
  const { properties = {}, required = [] } = toSchema(schema, "input") as {
    properties?: Record<string, JsonSchema>;
    required?: string[];
  };
  return Object.entries(properties).map(([name, property]) => ({
    name,
    in: where,
    required: where === "path" || required.includes(name),
    schema: property,
  }));
}

interface Listed extends Omit<RouteError, "status"> {
  status: RouteError["status"] | 401 | 403 | 413 | 500 | 503;
}

interface Parameter {
  name: string;
  in: "path" | "query" | "header";
  required: boolean;
  schema: JsonSchema;
}

/** Errors every route of this kind can return, besides its own. Codes match platform/http. */
function errorsOf(route: RouteContract): Listed[] {
  const list: Listed[] = [];
  if (route.params || route.query || route.body) {
    list.push({
      status: 400,
      code: "validation_failed",
      when: "A field is missing or wrong; details names each one",
    });
  }
  if (route.body) {
    list.push({
      status: 413,
      code: "body_too_large",
      when: `The body is over ${MAX_BODY_BYTES / 1024} KiB`,
    });
  }
  if (route.idempotent) {
    list.push({
      status: 400,
      code: "idempotency_key_required",
      when: `The Idempotency-Key header is ${route.idempotent === "optional" ? "" : "missing or "}not a UUID`,
    });
    list.push({
      status: 409,
      code: "idempotency_key_reused",
      when: "This Idempotency-Key was sent before with another request. Make a new key per action",
    });
  }
  if (route.access !== "public") {
    list.push(
      { status: 401, code: "not_signed_in", when: "No Bearer token" },
      {
        status: 401,
        code: "token_invalid",
        when: "The token is expired, foreign or badly signed. Sign in again",
      },
      {
        status: 503,
        code: "auth_unavailable",
        when: "The sign-in keys can't be fetched. Retry; don't sign out",
      },
      {
        status: 503,
        code: "database_busy",
        when: "The database took too long. Nothing was saved; retry with the same ids",
      },
    );
  }
  if (route.access !== "public" && route.access !== "signed_in") {
    list.push(
      { status: 403, code: "no_business", when: "The caller belongs to no business" },
      {
        status: 403,
        code: "permission_denied",
        when: `The caller lacks ${[route.access].flat().join(" or ")}`,
      },
    );
  }
  list.push(...(route.errors ?? []));
  const isAppCall = route.path.startsWith("/v1/") || route.path.startsWith("/auth/");
  if (isAppCall) {
    list.push({
      status: 503,
      code: "internal_error",
      when: "The database connection was lost. A write may have been saved: to retry, send the same Idempotency-Key",
    });
  }
  // The broad cap on every /v1 and /auth call (B178). A route that lists its own limit keeps it.
  if (isAppCall && !list.some((error) => error.code === "rate_limited")) {
    list.push({
      status: 429,
      code: "rate_limited",
      when: "Too many calls from this person or address in a minute. Try again later",
    });
  }
  list.push({
    status: 500,
    code: "internal_error",
    when: "A bug or an outage. The message is hidden; quote the requestId",
  });
  return list;
}

function responsesOf(route: RouteContract) {
  const { status, schema } = route.response;
  const responses: Record<string, unknown> = {
    [status]: schema
      ? {
          description: "Done",
          content: { "application/json": { schema: toSchema(schema, "output") } },
        }
      : { description: "Done, no body" },
  };
  if (route.revalidate) {
    responses[304] = { description: "Not changed since the ETag sent in If-None-Match, no body" };
  }
  const byStatus = new Map<number, Listed[]>();
  for (const error of errorsOf(route)) {
    byStatus.set(error.status, [...(byStatus.get(error.status) ?? []), error]);
  }
  for (const [code, errors] of [...byStatus].sort(([a], [b]) => a - b)) {
    responses[code] = {
      description: errors.map((error) => `${error.code}: ${error.when}`).join("\n\n"),
      content: { "application/json": { schema: ERROR_REF } },
    };
  }
  return responses;
}

function operationOf(route: RouteContract) {
  const parameters: Parameter[] = [
    ...toParameters("path", route.params),
    ...toParameters("query", route.query),
  ];
  if (route.idempotent) {
    parameters.push({
      name: "Idempotency-Key",
      in: "header",
      required: route.idempotent !== "optional",
      schema: { type: "string", format: "uuid" },
    });
  }
  if (route.revalidate) {
    parameters.push({
      name: "If-None-Match",
      in: "header",
      required: false,
      schema: { type: "string" },
    });
  }
  return {
    operationId: route.id,
    summary: route.summary,
    tags: [route.tag],
    security: route.access === "public" ? [] : [{ bearer: [] }],
    ...(route.access !== "public" ? { "x-permission": route.access } : {}),
    ...(parameters.length > 0 ? { parameters } : {}),
    ...(route.body
      ? {
          requestBody: {
            required: true,
            content: { "application/json": { schema: toSchema(route.body, "input") } },
          },
        }
      : {}),
    responses: responsesOf(route),
  };
}

/** The whole document. Same input, same output, so CI can compare it with the committed file. */
export function buildOpenApi(routes: readonly RouteContract[]) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const route of routes) {
    paths[route.path] = { ...paths[route.path], [route.method]: operationOf(route) };
  }
  return {
    openapi: "3.1.1",
    info: {
      title: "Jovi API",
      version: "1",
      description:
        "REST API of Jovi. Contract first: routes are defined in packages/shared/src/contract. " +
        "Rules: agent-os/standards/api/http-contract.md. Money is integer cents, times are ISO UTC.",
    },
    paths,
    components: {
      schemas: { ApiError: toSchema(apiErrorSchema, "output") },
      securitySchemes: {
        bearer: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description: "Supabase access token",
        },
      },
    },
  };
}
