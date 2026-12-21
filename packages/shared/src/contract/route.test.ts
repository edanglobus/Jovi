import { describe, expect, it } from "vitest";
import { z } from "zod";
import { contractProblems, defineRoute, pageOf, pageQuerySchema } from "./route";
import { apiRoutes } from "./routes";

const base = { tag: "jobs", summary: "A route", response: { status: 200 as const } };

describe("contract rules", () => {
  it("Given the contract, when it is checked, then every route has a unique id and a unique method and path", () => {
    const a = defineRoute({
      ...base,
      id: "listJobs",
      method: "get",
      path: "/v1/jobs",
      access: "job.view_all",
    });
    const sameId = defineRoute({ ...a, path: "/v1/other-jobs" });
    const samePath = defineRoute({ ...a, id: "listAllJobs" });

    expect(contractProblems(apiRoutes)).toEqual([]);
    expect(contractProblems([a, sameId])).toEqual(["listJobs: id is used twice"]);
    expect(contractProblems([a, samePath])).toEqual(["listAllJobs: GET /v1/jobs is used twice"]);
  });

  it("Given the contract, when it is checked, then routes that need sign-in are under /v1 and public routes are not", () => {
    const outside = defineRoute({
      ...base,
      id: "a",
      method: "get",
      path: "/jobs",
      access: "signed_in",
    });
    const inside = defineRoute({
      ...base,
      id: "b",
      method: "get",
      path: "/v1/ping",
      access: "public",
    });

    expect(contractProblems([outside, inside])).toEqual([
      "a: a route that needs sign-in must be under /v1",
      "b: a public route must be outside /v1 (auth runs on all of /v1)",
    ]);
  });

  it("Given the contract, when it is checked, then path segments are kebab-case and params are {camelCase}", () => {
    const good = defineRoute({
      ...base,
      id: "a",
      method: "get",
      path: "/v1/job-types/{jobTypeId}",
      access: "signed_in",
      params: z.object({ jobTypeId: z.uuid() }),
    });
    const camel = defineRoute({
      ...base,
      id: "b",
      method: "get",
      path: "/v1/jobTypes",
      access: "signed_in",
    });
    const colon = defineRoute({
      ...base,
      id: "c",
      method: "get",
      path: "/v1/jobs/:id",
      access: "signed_in",
    });
    const snake = defineRoute({
      ...base,
      id: "d",
      method: "get",
      path: "/v1/jobs/{job_id}",
      access: "signed_in",
    });

    expect(contractProblems([good])).toEqual([]);
    expect(
      contractProblems([camel, colon, snake]).filter((p) => p.includes("path segment")),
    ).toEqual([
      'b: path segment "jobTypes" must be kebab-case or a {camelCase} param',
      'c: path segment ":id" must be kebab-case or a {camelCase} param',
      'd: path segment "{job_id}" must be kebab-case or a {camelCase} param',
    ]);
  });

  it("Given a route, when it is checked, then every {param} in its path matches its params schema", () => {
    const good = defineRoute({
      ...base,
      id: "a",
      method: "get",
      path: "/v1/jobs/{jobId}",
      access: "signed_in",
      params: z.object({ jobId: z.uuid() }),
    });
    const missing = defineRoute({
      ...base,
      id: "b",
      method: "get",
      path: "/v1/jobs/{jobId}",
      access: "signed_in",
    });
    const renamed = defineRoute({
      ...base,
      id: "c",
      method: "get",
      path: "/v1/notes/{noteId}",
      access: "signed_in",
      params: z.object({ id: z.string() }),
    });

    expect(contractProblems([good])).toEqual([]);
    expect(contractProblems([missing, renamed])).toEqual([
      "b: {jobId} has no params schema",
      "c: {noteId} has no params schema",
      "c: params.id is not in the path",
    ]);
  });

  it("Given a money route, when it is checked now that the key store exists, then it is allowed", () => {
    const close = defineRoute({
      ...base,
      id: "closeJob",
      method: "post",
      path: "/v1/jobs/{jobId}/close",
      access: "job.close",
      idempotent: true,
      params: z.object({ jobId: z.uuid() }),
    });

    expect(contractProblems([close])).toEqual([]);
  });

  it("Given a list query, when limit is missing or out of range, then it defaults to 25 and refuses 0 or over 100", () => {
    expect(pageQuerySchema.parse({})).toEqual({ limit: 25 });
    expect(pageQuerySchema.parse({ limit: "100", cursor: "abc" })).toEqual({
      limit: 100,
      cursor: "abc",
    });
    expect(pageQuerySchema.safeParse({ limit: "0" }).success).toBe(false);
    expect(pageQuerySchema.safeParse({ limit: "101" }).success).toBe(false);
    expect(
      pageOf(z.object({ id: z.string() })).parse({ items: [{ id: "1" }], nextCursor: null }),
    ).toEqual({
      items: [{ id: "1" }],
      nextCursor: null,
    });
  });
});

// Spec: agent-os/specs/2026-12-19-0200-cheap-reads (B179).
describe("revalidate in the contract (B179)", () => {
  it("Given the contract, when routes are listed, then only `listJobTypes` and `listJobTypePercents` (B298) (`private, no-cache`), `getBusinessDetails`, `getBusinessLogo` (B148) and `listMembers` (`no-store`) are `revalidate`, and a non `get` route marked `revalidate` is refused", () => {
    const marked = apiRoutes.filter((route) => "revalidate" in route && route.revalidate);
    const post = defineRoute({
      ...base,
      id: "closeJob",
      method: "post",
      path: "/v1/jobs/{jobId}/close",
      access: "job.close",
      params: z.object({ jobId: z.uuid() }),
      revalidate: "private, no-cache",
    });

    expect(
      Object.fromEntries(
        marked.map((route) => [route.id, "revalidate" in route && route.revalidate]),
      ),
    ).toEqual({
      getBusinessDetails: "no-store",
      getBusinessLogo: "no-store",
      listJobTypePercents: "private, no-cache",
      listJobTypes: "private, no-cache",
      listMembers: "no-store",
    });
    expect(contractProblems(apiRoutes)).toEqual([]);
    expect(contractProblems([post])).toEqual(["closeJob: revalidate is only for get routes"]);
  });
});
