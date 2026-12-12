import { describe, expect, it } from "vitest";
import { createFakeErrorReporter, createNoopErrorReporter } from "./monitoring";

describe("error reporters", () => {
  it("the fake records what it captured", () => {
    const reporter = createFakeErrorReporter();

    reporter.capture(new Error("x"), { requestId: "r1" });

    expect(reporter.captured[0]?.context).toEqual({ requestId: "r1" });
  });

  it("the noop accepts errors and does nothing", () => {
    expect(() => createNoopErrorReporter().capture(new Error("x"), {})).not.toThrow();
  });
});
