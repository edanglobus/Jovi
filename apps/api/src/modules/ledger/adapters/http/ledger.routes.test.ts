// Spec: agent-os/specs/2026-12-14-0600-ledger-balance, 2026-12-15-0142-ledger-line-labels (B142)
import { type ApiError, listedLedgerEntrySchema } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["balance.view_all", "balance.view_own"] } },
  ann: {
    userId: ANN,
    businesses: { [BUSINESS]: ["job.accept", "job.close", "balance.view_own"] },
  },
  helper: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
};

/** Ann's three lines, newest first, with Postgres microsecond times. */
const annLines = [3, 2, 1].map((n) => ({
  id: `0193b6a0-7c00-7000-8000-0000000000e${n}`,
  tech_id: ANN,
  job_id: n === 1 ? null : JOB,
  kind: n === 3 ? "correction" : "job",
  cents: n * 1000,
  created_by: OLIVE,
  created_at: `2026-12-14T05:00:0${n}.123456+00:00`,
  // The page's own words (B142): the type name of the line's job, null with no job.
  job_type_name: n === 1 ? null : "Repair",
}));

/** Answers like ledger.balances and ledger.entries_page for the caller in the claims. */
function setup({ balancesAsTech = false } = {}) {
  const db = createFakeDb((text, params) => {
    if (text.includes("ledger.balances")) {
      // The database answers only the caller's own row to someone without balance.view_all.
      if (balancesAsTech) return [{ answer: [{ tech_id: ANN, balance_cents: -9200 }] }];
      return [
        {
          answer: [
            { tech_id: ANN, balance_cents: -9200 },
            { tech_id: DAN, balance_cents: 3000 },
          ],
        },
      ];
    }
    if (text.includes("ledger.entries_page")) {
      const [, tech, beforeAt, , rows] = params;
      if (tech !== ANN) return [{ answer: { outcome: "not_found" } }];
      const after = annLines.filter(
        (line) => beforeAt === null || line.created_at < String(beforeAt),
      );
      return [{ answer: { outcome: "ok", entries: after.slice(0, Number(rows)) } }];
    }
    return [{}];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
  });
  const get = (path: string, token = "ann") =>
    app.request(path, { headers: { authorization: `Bearer ${token}` } });
  return { get, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/balances", () => {
  it("given the owner, when they get balances for their business, then they get 200 with every tech's balance", async () => {
    const { get, db } = setup();
    const response = await get(`/v1/balances?businessId=${BUSINESS}`, "olive");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      balances: [
        { techId: ANN, balanceCents: -9200 },
        { techId: DAN, balanceCents: 3000 },
      ],
    });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS] });
  });

  it("given a tech, when they get balances, then they get 200 with only their own balance", async () => {
    const { get, db } = setup({ balancesAsTech: true });
    const response = await get(`/v1/balances?businessId=${BUSINESS}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ balances: [{ techId: ANN, balanceCents: -9200 }] });
    expect(db.calls[0]).toMatchObject({ userId: ANN, params: [BUSINESS] });
  });

  it("given a business the caller is not in, when they get balances, then the answer is 404; a caller without balance.view_own gets 403", async () => {
    const { get, db } = setup();
    const outside = await get(`/v1/balances?businessId=${OTHER_BUSINESS}`);
    const helper = await get(`/v1/balances?businessId=${BUSINESS}`, "helper");

    expect(outside.status).toBe(404);
    expect(helper.status).toBe(403);
    expect(db.calls).toHaveLength(0);
  });
});

describe("GET /v1/ledger-entries", () => {
  it("given a tech, when they get their entries, then they get 200 with a page and a next cursor, and the cursor gives the next page", async () => {
    const { get } = setup();
    const first = await get(`/v1/ledger-entries?businessId=${BUSINESS}&techId=${ANN}&limit=2`);
    const page = (await first.json()) as { items: { id: string }[]; nextCursor: string | null };
    const second = await get(
      `/v1/ledger-entries?businessId=${BUSINESS}&techId=${ANN}&limit=2&cursor=${page.nextCursor}`,
    );

    expect(first.status).toBe(200);
    expect(page.items).toEqual([
      {
        id: annLines[0]?.id,
        techId: ANN,
        jobId: JOB,
        kind: "correction",
        cents: 3000,
        createdBy: OLIVE,
        createdAt: "2026-12-14T05:00:03.123Z",
        jobTypeName: "Repair",
      },
      expect.objectContaining({ id: annLines[1]?.id, kind: "job", cents: 2000 }),
    ]);
    expect(page.nextCursor).toEqual(expect.any(String));
    expect(await second.json()).toEqual({
      items: [expect.objectContaining({ id: annLines[2]?.id })],
      nextCursor: null,
    });
  });

  it("given a tech's job entry and a correction entry, when they list their entries, then each answers jobTypeName with the job's type name", async () => {
    const { get } = setup();
    const response = await get(`/v1/ledger-entries?businessId=${BUSINESS}&techId=${ANN}`);
    const page = (await response.json()) as { items: { kind: string; jobTypeName: unknown }[] };

    expect(page.items.map((item) => [item.kind, item.jobTypeName])).toEqual([
      ["correction", "Repair"],
      ["job", "Repair"],
      ["job", null],
    ]);
  });

  it("given an entry with no job, when it is listed, then jobTypeName is null", async () => {
    const { get } = setup();
    const response = await get(`/v1/ledger-entries?businessId=${BUSINESS}&techId=${ANN}`);
    const page = (await response.json()) as { items: { jobId: string | null }[] };
    const noJob = page.items.find((item) => item.jobId === null);

    expect(noJob).toMatchObject({ jobId: null, jobTypeName: null });
  });

  it("given a listed entry, when it answers, then it holds no customer name, phone or address", async () => {
    const { get } = setup();
    const response = await get(`/v1/ledger-entries?businessId=${BUSINESS}&techId=${ANN}`);
    const page = (await response.json()) as { items: object[] };

    for (const item of page.items) {
      expect(Object.keys(item).sort()).toEqual(
        ["cents", "createdAt", "createdBy", "id", "jobId", "jobTypeName", "kind", "techId"].sort(),
      );
    }
  });

  it("given the answer, when it is checked against the contract, then every entry matches listedLedgerEntrySchema and the page order is newest first", async () => {
    const { get } = setup();
    const response = await get(`/v1/ledger-entries?businessId=${BUSINESS}&techId=${ANN}`);
    const page = (await response.json()) as { items: unknown[] };

    const parsed = page.items.map((item) => listedLedgerEntrySchema.safeParse(item).success);

    expect(parsed).toEqual([true, true, true]);
    expect(page.items.map((item) => (item as { id: string }).id)).toEqual(
      annLines.map((line) => line.id),
    );
  });

  it("given someone who sees every balance, when they list a tech's entries, then each entry answers its type name", async () => {
    const { get } = setup();
    const response = await get(`/v1/ledger-entries?businessId=${BUSINESS}&techId=${ANN}`, "olive");
    const page = (await response.json()) as { items: { jobTypeName: unknown }[] };

    expect(response.status).toBe(200);
    expect(page.items.map((item) => item.jobTypeName)).toEqual(["Repair", "Repair", null]);
  });

  it("given a page, when it is read, then the database is asked for one row more than the limit and the cursor keeps microseconds", async () => {
    const { get, db } = setup();
    const first = await get(`/v1/ledger-entries?businessId=${BUSINESS}&techId=${ANN}&limit=1`);
    const { nextCursor } = (await first.json()) as { nextCursor: string };
    await get(
      `/v1/ledger-entries?businessId=${BUSINESS}&techId=${ANN}&limit=1&cursor=${nextCursor}`,
    );

    expect(db.calls.map((call) => call.params)).toEqual([
      [BUSINESS, ANN, null, null, 2],
      [BUSINESS, ANN, annLines[0]?.created_at, annLines[0]?.id, 2],
    ]);
  });

  it("given a broken cursor, when entries are read, then the answer is 400 validation_failed at cursor", async () => {
    const { get, db } = setup();
    const response = await get(
      `/v1/ledger-entries?businessId=${BUSINESS}&techId=${ANN}&cursor=broken`,
    );

    expect(response.status).toBe(400);
    expect((await errorOf(response)).details?.map((d) => d.path)).toEqual(["cursor"]);
    expect(db.calls).toHaveLength(0);
  });

  it("given a tech, when they get another tech's entries, then the answer is 404", async () => {
    const { get } = setup();
    const response = await get(`/v1/ledger-entries?businessId=${BUSINESS}&techId=${DAN}`);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("given a business the caller is not in, when they get entries, then the answer is 404; a caller without balance.view_own gets 403", async () => {
    const { get, db } = setup();
    const outside = await get(`/v1/ledger-entries?businessId=${OTHER_BUSINESS}&techId=${ANN}`);
    const helper = await get(`/v1/ledger-entries?businessId=${BUSINESS}&techId=${ANN}`, "helper");

    expect(outside.status).toBe(404);
    expect(helper.status).toBe(403);
    expect(db.calls).toHaveLength(0);
  });
});
