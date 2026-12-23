// Spec: agent-os/specs/2026-12-15-1510-photo-shrink (B171: what a Storage PUT answer means)
import { describe, expect, it } from "vitest";
import { putAnswerFor } from "./put-answer";

describe("put answer", () => {
  it.each([200, 201, 204])("Given Storage answers %i to the PUT, then it is `ok`", (status) => {
    expect(putAnswerFor(status, "")).toEqual({ kind: "ok" });
  });

  it("Given Storage answers 409 to the PUT, then it is `already_there`", () => {
    expect(putAnswerFor(409, "")).toEqual({ kind: "already_there" });
  });

  it.each([400, 403, 500, 502, 503])(
    "Given Storage answers %i to the PUT (an expired signed link, or Storage down), then it is `unreachable` and the next round asks a fresh link",
    (status) => {
      expect(putAnswerFor(status, "")).toEqual({ kind: "unreachable" });
    },
  );

  it.each([401, 404, 413, 415])(
    "Given Storage answers %i to the PUT, then it is `refused` with the status",
    (status) => {
      expect(putAnswerFor(status, "")).toEqual({ kind: "refused", status });
    },
  );
});

// Spec: agent-os/specs/2026-12-23-2335-photo-upload-try-again (B500).
describe("put answer: a file Storage already has", () => {
  const answer = (statusCode: string, error: string) => JSON.stringify({ statusCode, error });

  it("Given Storage answers a Duplicate to the PUT, then it is `already_there`", () => {
    const read = putAnswerFor(400, answer("409", "Duplicate"));

    expect(read).toEqual({ kind: "already_there" });
  });

  it.each([
    ["an expired link", answer("400", "InvalidJWT")],
    ["an empty body", ""],
    ["a broken body", '{"statusCode":"409","error":"Dupl'],
  ])(
    "Given any other 400 (%s), then it is still `unreachable` and the next round asks a fresh link",
    (_name, body) => {
      const read = putAnswerFor(400, body);

      expect(read).toEqual({ kind: "unreachable" });
    },
  );
});
