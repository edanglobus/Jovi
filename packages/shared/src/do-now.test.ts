// Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs (B764).
import { describe, expect, it } from "vitest";
import { doNowProblem, mayDoNow } from "./do-now";

const mine = { status: "accepted", techId: "me" } as const;
const carlos = { status: "accepted", techId: "carlos" } as const;
const OWNER = ["job.create", "job.view_all"];
const TECH = ["job.update_status"];

describe("who may do a job now", () => {
  it("Given someone who edits jobs, then any taken job; a tech, then only their own", () => {
    expect(mayDoNow(carlos, OWNER, "me")).toBe(true);
    expect(mayDoNow(mine, TECH, "me")).toBe(true);
    expect(mayDoNow(carlos, TECH, "me")).toBe(false);
    expect(mayDoNow(carlos, ["job.create"], "me")).toBe(false);
    expect(mayDoNow(mine, ["job.view_all"], "me")).toBe(false);
  });

  it("Given a job with no tech, or one someone set off to, then nobody", () => {
    expect(mayDoNow({ status: "accepted", techId: null }, OWNER, "me")).toBe(false);
    expect(mayDoNow({ status: "on_the_way", techId: "me" }, OWNER, "me")).toBe(false);
  });
});

describe("what a refusal means", () => {
  it.each([
    ["tech_busy", "busy"],
    ["illegal_status_change", "changed"],
    ["job_tech_changed", "changed"],
    ["not_found", "changed"],
    ["permission_denied", "changed"],
    ["service_unavailable", "offline"],
    ["internal_error", "failed"],
  ])("Given %s, then %s", (code, problem) => {
    expect(doNowProblem(code)).toBe(problem);
  });
});
