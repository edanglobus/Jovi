// Spec: agent-os/specs/2026-12-14-1150-create-job-screen (open job warning, API field errors, offline)
import { describe, expect, it } from "vitest";
import { outcomeOf } from "./send";

const job = { id: "0193b6a0-7c00-7000-8000-0000000000c1" };

describe("outcomeOf", () => {
  it("Given the job was created, when the answer comes back, then the outcome is created", () => {
    expect(outcomeOf({ ok: true, value: { job, customer: null } })).toEqual({ kind: "created" });
  });

  it("Given the phone has an open job, when the answer comes back, then the outcome is the open job warning", () => {
    const error = { code: "open_job_exists", message: "This phone already has an open job" };
    expect(outcomeOf({ ok: false, status: 409, error })).toEqual({ kind: "open_job" });
  });

  it("Given the API refuses fields, when the answer comes back, then each problem goes under its field", () => {
    const error = {
      code: "validation_failed",
      message: "Check the fields",
      details: [{ path: "customFields.vehicle_make", message: "Must be text" }],
    };
    expect(outcomeOf({ ok: false, status: 400, error })).toEqual({
      kind: "invalid",
      fieldErrors: { "customFields.vehicle_make": "Must be text" },
    });
  });

  it("Given the network failed, when the answer comes back, then the outcome is offline and the draft stays", () => {
    const error = { code: "service_unavailable", message: "No connection" };
    expect(outcomeOf({ ok: false, error })).toEqual({ kind: "offline" });
  });

  it("Given any other failure, when the answer comes back, then it is shown as an error with its code", () => {
    const error = { code: "permission_denied", message: "No" };
    expect(outcomeOf({ ok: false, status: 403, error })).toEqual({ kind: "failed", error });
  });
});
