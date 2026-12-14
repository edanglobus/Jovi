import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor } from "./cursor";

const AT = "2026-12-14T05:00:00.123456+00:00";
const ID = "0193b6a0-7c00-7000-8000-0000000000e1";

describe("list cursor", () => {
  it("given a row's time and id, when encoded and decoded, then the same time (microseconds kept) and id come back", () => {
    expect(decodeCursor(encodeCursor(AT, ID))).toEqual({ at: AT, id: ID });
  });

  it.each([
    ["not base64 JSON", "%%%"],
    ["a JSON object", Buffer.from('{"at":1}').toString("base64url")],
    ["a bad time", Buffer.from(JSON.stringify(["yesterday", ID])).toString("base64url")],
    ["a bad id", Buffer.from(JSON.stringify([AT, "x"])).toString("base64url")],
  ])("given %s, when decoded, then it is null", (_name, cursor) => {
    expect(decodeCursor(cursor)).toBeNull();
  });
});
