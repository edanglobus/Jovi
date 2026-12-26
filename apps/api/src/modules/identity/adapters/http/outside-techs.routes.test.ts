// What the outside tech routes refuse before the database is asked (B652). All the rest runs on a
// real Postgres: outside-techs.routes.db.test.ts.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b652.md
import type { ApiError, PermissionKey } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const OTIS = "0193b6a0-7c00-7000-8000-0000000000c1";
const LIST = `/v1/outside-techs?businessId=${BUSINESS}`;
const ONE = `/v1/outside-techs/${OTIS}`;

/** The app for a caller with these rights. The database only counts what it is asked. */
function setup(...rights: PermissionKey[]) {
  const db = createFakeDb(() => []);
  const caller: Caller = { userId: OLIVE, businesses: { [BUSINESS]: rights } };
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async () => caller,
    db,
  });
  const ask = (method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { "content-type": "application/json", authorization: "Bearer olive" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  return {
    db,
    list: (query = "") => ask("GET", `${LIST}${query}`),
    edit: (fields: object) => ask("PATCH", ONE, { businessId: BUSINESS, ...fields }),
    remove: () => ask("DELETE", `${ONE}?businessId=${BUSINESS}`),
  };
}

const answerOf = async (response: Response) => [
  response.status,
  ((await response.json()) as ApiError).error.code,
];
const DENIED = [403, "permission_denied"];
const INVALID = [400, "validation_failed"];

describe("outside techs, refused before the database", () => {
  it("Given a tech, when they call any of the three routes, then 403", async () => {
    const { db, list, edit, remove } = setup("job.accept", "job.close", "balance.view_own");

    const answers = await Promise.all([list(), edit({ name: "Otis" }), remove()]);

    expect(await Promise.all(answers.map(answerOf))).toEqual([DENIED, DENIED, DENIED]);
    expect(db.calls).toEqual([]);
  });

  it("Given `job.assign` without `team.manage`, or `team.manage` without `job.assign`, when the list is read, then 403", async () => {
    const assigner = setup("job.assign");
    const manager = setup("team.manage", "team.erase");

    const answers = await Promise.all([assigner.list(), manager.list()]);

    expect(await Promise.all(answers.map(answerOf))).toEqual([DENIED, DENIED]);
    expect([...assigner.db.calls, ...manager.db.calls]).toEqual([]);
  });

  it("Given `team.manage` without `team.erase`, when a person is removed, then 403", async () => {
    const { db, remove } = setup("team.manage", "job.assign");

    const answer = await remove();

    expect(await answerOf(answer)).toEqual(DENIED);
    expect(db.calls).toEqual([]);
  });

  it("Given an edit with no field or a wrong one, or a cursor we did not make, when it is sent, then 400 and nothing is saved", async () => {
    const { db, edit, list } = setup("team.manage", "job.assign");

    const answers = await Promise.all([
      edit({}),
      edit({ techPercent: 101 }),
      edit({ phone: "12" }),
      list("&cursor=not-ours"),
    ]);

    expect(await Promise.all(answers.map(answerOf))).toEqual([INVALID, INVALID, INVALID, INVALID]);
    expect(db.calls).toEqual([]);
  });
});
