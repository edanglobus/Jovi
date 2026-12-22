// Spec: agent-os/specs/2026-12-22-2301-get-started-card (The card): the step that gets Start and the minutes.
import { describe, expect, it } from "vitest";
import { type GetStartedStepKey, getStartedNext, getStartedStepKeys, showsMinutes } from "./index";

const steps = (...done: GetStartedStepKey[]) =>
  getStartedStepKeys.map((key) => ({ key, done: done.includes(key) }));
const all = () => true;

describe("getStartedNext", () => {
  it("Given steps done out of order (a job but no invite), then it is the first open one", () => {
    expect(getStartedNext(steps("job_types_and_split", "create_job"), all)).toBe("invite_tech");
  });

  it("Given the first open step can't be opened by this person, then it is the next one they can open", () => {
    const next = getStartedNext(steps("job_types_and_split"), (key) => key !== "invite_tech");

    expect(next).toBe("create_job");
  });

  it("Given every step is done, or none can be opened, then there is none", () => {
    expect(getStartedNext(steps(...getStartedStepKeys), all)).toBeNull();
    expect(getStartedNext(steps(), () => false)).toBeNull();
  });
});

describe("showsMinutes", () => {
  it("Given the first job is not created, then the minutes show; given it is, then they do not", () => {
    expect(showsMinutes(steps("job_types_and_split", "invite_tech"))).toBe(true);
    expect(showsMinutes(steps("create_job"))).toBe(false);
  });
});
