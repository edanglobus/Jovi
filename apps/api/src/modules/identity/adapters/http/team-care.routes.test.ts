// B624 API acceptance. Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const WEEK = "0193b6a0-7c00-7000-8000-0000000000f1";
const TIME_OFF = `/v1/businesses/${BUSINESS}/time-off`;

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["team.manage", "job.view_all"] } },
  dani: { userId: DANI, businesses: { [BUSINESS]: ["job.accept"] } },
};
const week = { id: WEEK, userId: DANI, firstDay: "2026-12-28", lastDay: "2027-01-02" };
const row = { id: WEEK, user_id: DANI, first_day: "2026-12-28", last_day: "2027-01-02" };

function setup(answer: unknown) {
  const db = createFakeDb(() => [{ answer }]);
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => callers[token] as Caller,
    db,
  });
  const ask = (method: string, path: string, body?: unknown, token = "olive") =>
    app.request(path, {
      method,
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  return { ask, db };
}
const codeOf = async (answer: Response) => ((await answer.json()) as ApiError).error.code;

describe("private notes", () => {
  const send = (notes: string) => ({ businessId: BUSINESS, userId: DANI, notes });

  it("Given notes for a tech, then they are saved and answered", async () => {
    const { ask, db } = setup({ outcome: "saved", user_id: DANI, notes: "Has the van keys" });

    const answer = await ask("POST", "/v1/members/notes", send("Has the van keys "));

    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ member: { userId: DANI, notes: "Has the van keys" } });
    expect(db.calls[0]?.params).toEqual([BUSINESS, DANI, "Has the van keys"]);
  });

  it("Given someone not on the team, over 2,000 characters, or no `team.manage`, then it is refused", async () => {
    const { ask } = setup({ outcome: "not_found" });

    const stranger = await ask("POST", "/v1/members/notes", send("x"));
    const long = await ask("POST", "/v1/members/notes", send("x".repeat(2001)));
    const tech = await ask("POST", "/v1/members/notes", send("x"), "dani");

    expect([stranger.status, long.status, tech.status]).toEqual([404, 400, 403]);
  });
});

// Spec: agent-os/specs/2026-12-26-2300-location-per-tech
describe("the location switch", () => {
  const send = (locationOn: unknown) => ({ businessId: BUSINESS, userId: DANI, locationOn });

  it("Given `team.manage`, when the switch is sent, then it is saved and answered", async () => {
    const { ask, db } = setup({ outcome: "saved", user_id: DANI, location_on: true });

    const answer = await ask("POST", "/v1/members/location", send(true));

    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ member: { userId: DANI, locationOn: true } });
    expect(db.calls[0]?.params).toEqual([BUSINESS, DANI, true]);
  });

  it("Given someone not on the team, no yes or no, or no `team.manage`, then it is refused", async () => {
    const { ask } = setup({ outcome: "not_found" });

    const stranger = await ask("POST", "/v1/members/location", send(true));
    const unclear = await ask("POST", "/v1/members/location", send("yes"));
    const tech = await ask("POST", "/v1/members/location", send(true), "dani");

    expect([stranger.status, unclear.status, tech.status]).toEqual([404, 400, 403]);
  });
});

describe("days off", () => {
  it("Given days off, then they are saved, listed from a day on, and removed", async () => {
    const saved = await setup({ outcome: "saved", time_off: row }).ask("POST", TIME_OFF, week);
    const listed = await setup([row]).ask("GET", `${TIME_OFF}?from=2026-12-25`);
    const removed = await setup(null).ask("DELETE", `${TIME_OFF}/${WEEK}`);

    expect(await saved.json()).toEqual({ timeOff: week });
    expect(await listed.json()).toEqual({ timeOff: [week] });
    expect(removed.status).toBe(204);
  });

  it.each([
    ["overlaps", 409, "time_off_overlaps"],
    ["id_taken", 409, "time_off_id_taken"],
    ["not_found", 404, "not_found"],
  ])("Given the database answers %s, then the answer is %i %s", async (outcome, status, code) => {
    const answer = await setup({ outcome }).ask("POST", TIME_OFF, week);

    expect([answer.status, await codeOf(answer)]).toEqual([status, code]);
  });

  it("Given a last day before the first, then nothing is saved", async () => {
    const { ask, db } = setup(null);

    const answer = await ask("POST", TIME_OFF, { ...week, lastDay: "2026-12-27" });

    expect(answer.status).toBe(400);
    expect(db.calls).toEqual([]);
  });

  it("Given a tech, then the list and every change are refused", async () => {
    const { ask, db } = setup(null);

    const answers = await Promise.all([
      ask("GET", `${TIME_OFF}?from=2026-12-25`, undefined, "dani"),
      ask("POST", TIME_OFF, week, "dani"),
      ask("DELETE", `${TIME_OFF}/${WEEK}`, undefined, "dani"),
    ]);

    expect(answers.map(({ status }) => status)).toEqual([403, 403, 403]);
    expect(db.calls).toEqual([]);
  });
});
