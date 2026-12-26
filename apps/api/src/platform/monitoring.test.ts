import { inspect } from "node:util";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  createFakeErrorReporter,
  createNoopErrorReporter,
  type ErrorReporter,
  safeReporter,
} from "./monitoring";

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

// B742. Spec: agent-os/specs/2026-12-26-1810-unreadable-answers
describe("safeReporter (B742)", () => {
  const unreadable = () =>
    z.record(z.string(), z.number()).safeParse({ "Maria Lopez": "x" }).error as Error;

  function reported(error: unknown) {
    const seen: unknown[][] = [];
    const tracker: ErrorReporter = { capture: (...args) => seen.push(args) };
    safeReporter(tracker).capture(error, { step: "outbox claim" });
    return { seen, text: inspect(seen, { depth: Number.POSITIVE_INFINITY, showHidden: true }) };
  }

  it("Given any caller of the reporter, when it reports a raw `ZodError`, then the tracker gets the safe error and the same context", () => {
    const { seen, text } = reported(unreadable());

    expect(seen).toEqual([[expect.any(Error), { step: "outbox claim" }]]);
    expect(text).toContain("unreadable data at * (invalid_type)");
    expect(text).not.toMatch(/Maria|Lopez/);
  });

  it("Given an `AggregateError` that holds a `ZodError`, when it is reported, then its errors are safe too", () => {
    const down = new Error("db down");
    const { seen, text } = reported(new AggregateError([down, unreadable()], "two failed"));

    const error = seen[0]?.[0] as AggregateError;
    expect(error).toBeInstanceOf(AggregateError);
    expect(error.message).toBe("two failed");
    expect(error.errors[0]).toBe(down);
    expect(text).toContain("unreadable data at * (invalid_type)");
    expect(text).not.toMatch(/Maria|Lopez/);
  });

  it("Given an error with no `ZodError` in it, when it is reported, then the tracker gets that same error", () => {
    const plain = new AggregateError([new Error("a")], "one failed");

    expect(reported(plain).seen[0]?.[0]).toBe(plain);
  });
});
