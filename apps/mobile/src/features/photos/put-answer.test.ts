// Spec: agent-os/specs/2026-12-15-1510-photo-shrink (B171: what a Storage PUT answer means)
import { describe, expect, it } from "vitest";
import { putAnswerFor } from "./put-answer";

describe("put answer", () => {
  it.each([200, 201, 204])("Given Storage answers %i to the PUT, then it is `ok`", (status) => {
    expect(putAnswerFor(status)).toEqual({ kind: "ok" });
  });

  it("Given Storage answers 409 to the PUT, then it is `already_there`", () => {
    expect(putAnswerFor(409)).toEqual({ kind: "already_there" });
  });

  it.each([400, 403, 500, 502, 503])(
    "Given Storage answers %i to the PUT (an expired signed link, or Storage down), then it is `unreachable` and the next round asks a fresh link",
    (status) => {
      expect(putAnswerFor(status)).toEqual({ kind: "unreachable" });
    },
  );

  it.each([401, 404, 413, 415])(
    "Given Storage answers %i to the PUT, then it is `refused` with the status",
    (status) => {
      expect(putAnswerFor(status)).toEqual({ kind: "refused", status });
    },
  );
});
