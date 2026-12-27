// Spec: agent-os/specs/2026-12-14-0600-ledger-balance, 2026-12-15-0142-ledger-line-labels (B142),
// 2026-12-15-0630-owner-balances (B89 names on balances), 2026-12-23-1433-phone-money-v4 (B381)
import {
  type ApiError,
  type ListedBalance,
  listedBalanceSchema,
  listedLedgerEntrySchema,
} from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const EVE = "0193b6a0-7c00-7000-8000-0000000000a4";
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
  bob: {
    userId: OLIVE,
    businesses: { [OTHER_BUSINESS]: ["balance.view_all", "balance.view_own"] },
  },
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
  // Design changes of Dec 27 (3): the job's number, and the money behind a job line.
  job_number: n === 1 ? null : 1042,
  pay:
    n === 2
      ? { paid_to: "business", payment_method: "card", paid_cents: 5000, tech_share_cents: 2000 }
      : null,
  // Why the owner corrected (B259): only a correction line has one.
  reason: n === 3 ? "Customer paid for a second lock" : null,
}));

/** The balance rows as ledger.balances answers them (B381: jobs, settled_at in Postgres time). */
const annRow = {
  tech_id: ANN,
  tech_name: "Ann",
  balance_cents: -9200,
  jobs: 2,
  settled_at: "2026-12-19T03:00:00.123456+00:00",
};
const danRow = {
  tech_id: DAN,
  tech_name: "Dan",
  balance_cents: 3000,
  jobs: 1,
  settled_at: null,
};
// Eve's person was deleted: her row stays, with no name (B89).
const eveRow = {
  tech_id: EVE,
  tech_name: null,
  balance_cents: -500,
  jobs: 1,
  settled_at: null,
};
const annBalance = {
  techId: ANN,
  techName: "Ann",
  balanceCents: -9200,
  jobs: 2,
  settledAt: "2026-12-19T03:00:00.123Z",
};

/** Answers like ledger.balances and ledger.entries_page for the caller in the claims. */
function setup({ balancesAsTech = false } = {}) {
  const db = createFakeDb((text, params) => {
    if (text.includes("ledger.balances")) {
      // The database answers only the caller's own row to someone without balance.view_all.
      if (balancesAsTech) {
        return [{ answer: [annRow] }];
      }
      return [{ answer: [annRow, danRow, eveRow] }];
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
  const get = (path: string, token = "ann", headers: Record<string, string> = {}) =>
    app.request(path, { headers: { authorization: `Bearer ${token}`, ...headers } });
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
        annBalance,
        { techId: DAN, techName: "Dan", balanceCents: 3000, jobs: 1, settledAt: null },
        { techId: EVE, techName: null, balanceCents: -500, jobs: 1, settledAt: null },
      ],
    });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS] });
  });

  it("Given the owner, when they call `GET /v1/balances`, then each balance has `techId`, `techName`, `balanceCents`, `jobs` and `settledAt`", async () => {
    const { get } = setup();

    const response = await get(`/v1/balances?businessId=${BUSINESS}`, "olive");

    expect(response.status).toBe(200);
    const { balances } = (await response.json()) as { balances: Record<string, unknown>[] };
    expect(balances.map((row) => Object.keys(row).sort())).toEqual([
      ["balanceCents", "jobs", "settledAt", "techId", "techName"],
      ["balanceCents", "jobs", "settledAt", "techId", "techName"],
      ["balanceCents", "jobs", "settledAt", "techId", "techName"],
    ]);
    expect(balances.map((row) => listedBalanceSchema.strict().safeParse(row).success)).toEqual([
      true,
      true,
      true,
    ]);
    expect(balances.map((row) => row.techName)).toEqual(["Ann", "Dan", null]);
  });

  it("Given the route, then it answers `jobs` and `settledAt` as a UTC time, and every balance is the number it was before", async () => {
    const { get } = setup();

    const response = await get(`/v1/balances?businessId=${BUSINESS}`, "olive");

    expect(response.status).toBe(200);
    const { balances } = (await response.json()) as { balances: ListedBalance[] };
    expect(balances.map((row) => [row.jobs, row.settledAt])).toEqual([
      [2, "2026-12-19T03:00:00.123Z"],
      [1, null],
      [1, null],
    ]);
    expect(balances.map((row) => row.balanceCents)).toEqual([-9200, 3000, -500]);
  });

  it("Given business A's owner, when they read business B's balances, then they get 404 (API unchanged)", async () => {
    const { get, db } = setup();

    const response = await get(`/v1/balances?businessId=${BUSINESS}`, "bob");

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toHaveLength(0);
  });

  it("given a tech, when they get balances, then they get 200 with only their own balance", async () => {
    const { get, db } = setup({ balancesAsTech: true });
    const response = await get(`/v1/balances?businessId=${BUSINESS}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      balances: [annBalance],
    });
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
        jobNumber: 1042,
        pay: null,
        reason: "Customer paid for a second lock",
      },
      expect.objectContaining({
        id: annLines[1]?.id,
        kind: "job",
        cents: 2000,
        jobNumber: 1042,
        pay: { paidTo: "business", paymentMethod: "card", paidCents: 5000, techShareCents: 2000 },
      }),
    ]);
    expect(page.nextCursor).toEqual(expect.any(String));
    expect(await second.json()).toEqual({
      items: [expect.objectContaining({ id: annLines[2]?.id })],
      nextCursor: null,
    });
  });

  it("given a tech's job entry and a correction entry, when they list their entries, then each answers jobTypeName with the job's type name, and an entry with no job answers null", async () => {
    const { get } = setup();
    const response = await get(`/v1/ledger-entries?businessId=${BUSINESS}&techId=${ANN}`);
    const page = (await response.json()) as {
      items: { kind: string; jobId: string | null; jobTypeName: unknown }[];
    };

    expect(page.items.map((item) => [item.kind, item.jobId !== null, item.jobTypeName])).toEqual([
      ["correction", true, "Repair"],
      ["job", true, "Repair"],
      ["job", false, null],
    ]);
  });

  it("given a listed entry, when it answers, then it holds no customer name, phone or address", async () => {
    const { get } = setup();
    const response = await get(`/v1/ledger-entries?businessId=${BUSINESS}&techId=${ANN}`);
    const page = (await response.json()) as { items: object[] };

    for (const item of page.items) {
      expect(Object.keys(item).sort()).toEqual(
        [
          "cents",
          "createdAt",
          "createdBy",
          "id",
          "jobId",
          "jobNumber",
          "jobTypeName",
          "kind",
          "pay",
          "reason",
          "techId",
        ].sort(),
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

// Spec: agent-os/specs/2026-12-19-0026-correction-reason (B259)
describe("GET /v1/ledger-entries reasons", () => {
  it("Given a tech, when they read their own lines, then they see the reason; a tech without `balance.view_all` asking for another tech's lines gets 404", async () => {
    const { get } = setup();

    const own = await get(`/v1/ledger-entries?businessId=${BUSINESS}&techId=${ANN}`);
    const other = await get(`/v1/ledger-entries?businessId=${BUSINESS}&techId=${DAN}`);

    expect(own.status).toBe(200);
    const page = (await own.json()) as { items: { kind: string; reason: unknown }[] };
    expect(page.items.map((item) => [item.kind, item.reason])).toEqual([
      ["correction", "Customer paid for a second lock"],
      ["job", null],
      ["job", null],
    ]);
    expect(other.status).toBe(404);
    expect((await errorOf(other)).code).toBe("not_found");
  });
});

// Spec: agent-os/specs/2026-12-19-0200-cheap-reads (B179).
describe("GET /v1/balances is never cached (B179)", () => {
  it("Given a money read (balances), when it is answered, then it has `Cache-Control: no-store` and no `ETag`, and an `If-None-Match` still gets 200", async () => {
    const { get } = setup();

    const response = await get(`/v1/balances?businessId=${BUSINESS}`, "olive");
    const again = await get(`/v1/balances?businessId=${BUSINESS}`, "olive", {
      "if-none-match": "*",
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("etag")).toBeNull();
    expect(again.status).toBe(200);
    expect(again.headers.get("etag")).toBeNull();
  });
});
