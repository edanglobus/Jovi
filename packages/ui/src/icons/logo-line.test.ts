// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Colors and parts): the logo line of the day.
import { describe, expect, it } from "vitest";
import { shareDone } from "./logo-line";

describe("how much of the logo line is drawn", () => {
  it.each([
    { done: 0, all: 8, share: 0 },
    { done: 2, all: 8, share: 0.25 },
    { done: 8, all: 8, share: 1 },
    { done: 0, all: 0, share: 0 },
    // A job closed twice by two phones is never more than the day.
    { done: 9, all: 8, share: 1 },
  ])("Given $done of $all jobs done, then the share is $share", ({ done, all, share }) => {
    expect(shareDone(done, all)).toBe(share);
  });
});
