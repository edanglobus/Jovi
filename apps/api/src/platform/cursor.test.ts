import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor, pageOfRows } from "./cursor";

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

describe("pageOfRows", () => {
  const rows = [3, 2, 1].map((n) => ({
    at: `2026-12-14T05:00:0${n}.5+00:00`,
    id: `${ID.slice(0, -1)}${n}`,
    value: n,
  }));

  it("given one row more than the limit, when paged, then the limit is shown and the cursor points at the last shown row", () => {
    const page = pageOfRows(rows, 2);
    expect(page.items).toEqual([3, 2]);
    expect(decodeCursor(page.nextCursor ?? "")).toEqual({ at: rows[1]?.at, id: rows[1]?.id });
  });

  it("given no more rows than the limit, when paged, then there is no next cursor", () => {
    expect(pageOfRows(rows, 3)).toEqual({ items: [3, 2, 1], nextCursor: null });
  });
});
