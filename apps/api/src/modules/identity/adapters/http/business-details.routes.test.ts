// B179 acceptance for business details. Spec: agent-os/specs/2026-12-19-0200-cheap-reads
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["business.manage"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
};

/** A database that answers like identity.business_details and identity.update_business. */
function setup() {
  const state = { name: "Key Pro" };
  const row = () => ({
    id: BUSINESS,
    name: state.name,
    phone: null,
    address: null,
    time_zone: "America/New_York",
    google_place: null,
  });
  const db = createFakeDb((text, params) => {
    if (text.includes("update_business")) {
      state.name = String(params[1]);
      return [{ answer: { outcome: "updated", business: row() } }];
    }
    return [{ answer: { outcome: "found", business: row() } }];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const caller = callers[token];
      if (!caller) throw new Error("unknown test token");
      return caller;
    },
    db,
  });
  const read = (token: string, headers: Record<string, string> = {}) =>
    app.request(`/v1/businesses/${BUSINESS}`, {
      headers: { authorization: `Bearer ${token}`, ...headers },
    });
  const rename = (name: string) =>
    app.request(`/v1/businesses/${BUSINESS}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: "Bearer olive" },
      body: JSON.stringify({ name }),
    });
  return { read, rename, db };
}

describe("GET /v1/businesses/{businessId} revalidates (B179)", () => {
  it("Given an owner who read business details, when they read again with that `ETag`, then the answer is `Cache-Control: no-store` and 304; after the details change it is 200 with a new `ETag`", async () => {
    const { read, rename } = setup();
    const first = await read("olive");
    const etag = first.headers.get("etag") ?? "";

    const same = await read("olive", { "if-none-match": etag });
    await rename("Lock Pro");
    const changed = await read("olive", { "if-none-match": etag });

    expect(first.status).toBe(200);
    expect(etag).toMatch(/^W\/"/);
    expect(first.headers.get("cache-control")).toBe("no-store");
    expect(same.status).toBe(304);
    expect(same.headers.get("etag")).toBe(etag);
    expect(await same.text()).toBe("");
    expect(changed.status).toBe(200);
    expect(changed.headers.get("etag")).toMatch(/^W\/"/);
    expect(changed.headers.get("etag")).not.toBe(etag);
  });

  it("Given `If-None-Match: *`, when an owner reads business details, then the answer is 304", async () => {
    const { read } = setup();

    const res = await read("olive", { "if-none-match": "*" });

    expect(res.status).toBe(304);
  });

  it("Given a tech (no `business.manage`), when they read business details with an owner's `ETag`, then they get the same refusal as without it", async () => {
    const { read, db } = setup();
    const etag = (await read("olive")).headers.get("etag") ?? "";
    db.calls.length = 0;

    const res = await read("ann", { "if-none-match": etag });

    expect(etag).toMatch(/^W\//);
    expect(res.status).toBe(403);
    expect(res.headers.get("etag")).toBeNull();
    expect(((await res.json()) as ApiError).error.code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });
});
