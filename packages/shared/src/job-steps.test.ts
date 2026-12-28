// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Colors and parts, B894).
import { tokens } from "@jovi/tokens";
import { describe, expect, it } from "vitest";
import { createTranslator, JOB_STEPS, jobStep, STEP_LOOK, stepTextKey, stepTexts } from "./index";

const t = createTranslator({ locale: "en-US", texts: stepTexts });

describe("a job's step in the Servlex look (B894)", () => {
  it("Given each step, then its color, its words and its icon come from one place for the phone and the web", () => {
    const looks = JOB_STEPS.map((step) => [t(stepTextKey(step)), STEP_LOOK[step]]);

    expect(looks).toEqual([
      ["Late", { color: "late", icon: "clock" }],
      ["Needs a tech", { color: "needsTech", icon: "user" }],
      ["Waiting for an answer", { color: "waiting", icon: "clock" }],
      ["Accepted", { color: "accepted", icon: "calendar" }],
      ["On the way", { color: "onTheWay", icon: "directions" }],
      ["Arrived", { color: "arrived", icon: "map" }],
      ["Done", { color: "done", icon: "check" }],
    ]);
    const colors = Object.keys(tokens.color.semantic.step);
    for (const { color } of Object.values(STEP_LOOK)) {
      expect(colors).toEqual(expect.arrayContaining([color, `${color}Text`]));
    }
  });

  it("Given a job, then its step follows its status, and one that was offered waits for an answer", () => {
    const steps = [
      jobStep({ status: "new", offeredTo: 0 }),
      jobStep({ status: "offered", offeredTo: 0 }),
      jobStep({ status: "offered", offeredTo: 2 }),
      jobStep({ status: "accepted", offeredTo: 0 }),
      jobStep({ status: "on_the_way", offeredTo: 0 }),
      jobStep({ status: "arrived", offeredTo: 0 }),
      jobStep({ status: "done", offeredTo: 0 }),
      jobStep({ status: "canceled", offeredTo: 0 }),
    ];

    expect(steps).toEqual([
      "needs_tech",
      "needs_tech",
      "offered",
      "accepted",
      "on_the_way",
      "arrived",
      "done",
      null,
    ]);
  });
});
