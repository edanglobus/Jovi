// B175: the real db marks its transactions. Spec: agent-os/specs/2026-12-15-1630-db-connections
import { type AddressInfo, connect, createServer } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { callerClaims, createPostgresDb, insideTransaction } from "./db";
import { startTestDb, type TestDb } from "./testing";

let testDb: TestDb;

beforeAll(async () => {
  testDb = await startTestDb();
}, 60_000);

afterAll(async () => {
  await testDb?.stop();
});

describe("insideTransaction on a real db (B175)", () => {
  it("Given work running inside db.asCaller, when it asks insideTransaction(), then the answer is true; outside, false (real db)", async () => {
    const db = testDb.openDb(1);
    const userId = await testDb.signUp("+15125550175");

    const inside = await db.asCaller(userId, async (query) => {
      await query("select 1");
      return insideTransaction();
    });

    expect(inside).toBe(true);
    expect(insideTransaction()).toBe(false);
  });

  it("Given work running inside db.asSystem, when it asks insideTransaction(), then the answer is true (real db)", async () => {
    const db = testDb.openDb(1);

    const inside = await db.asSystem(async (query) => {
      await query("select 1");
      return insideTransaction();
    });

    expect(inside).toBe(true);
    expect(insideTransaction()).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-26-1745-app-speed, "Fewer trips to the database"
describe("trips to the database (real db)", () => {
  const userId = "0193b6a0-7c00-7000-8000-0000000000a0";

  /** The database behind a door that counts how often the API sent something and waited for the answer. */
  async function countedDb() {
    const target = new URL(testDb.loginUrl);
    const { hostname, port } = target;
    let trips = 0;
    let isWaiting = false;
    const door = createServer((client) => {
      const server = connect(Number(port), hostname);
      client.on("data", (bytes) => {
        if (!isWaiting) trips += 1;
        isWaiting = true;
        server.write(bytes);
      });
      server.on("data", (bytes) => {
        isWaiting = false;
        client.write(bytes);
      });
      client.on("close", () => server.destroy());
      server.on("close", () => client.destroy());
      client.on("error", () => undefined);
      server.on("error", () => undefined);
    });
    await new Promise<void>((resolve) => door.listen(0, "127.0.0.1", resolve));
    target.port = String((door.address() as AddressInfo).port);
    const db = createPostgresDb(target.href, 1);
    return {
      db,
      tripsOf: async (work: () => Promise<unknown>) => {
        trips = 0;
        await work();
        return trips;
      },
      stop: async () => {
        await db.close();
        door.close();
      },
    };
  }

  it("Given a query that ran before, when a caller runs it, then the whole call takes 3 trips: begin, the query with its setup, commit", async () => {
    const { db, tripsOf, stop } = await countedDb();
    const read = () => db.asCaller(userId, (query) => query("select $1::uuid as id", [userId]));
    await read();

    expect(await tripsOf(read)).toBe(3);
    await stop();
  });

  it("Given a call, when its first query runs, then it already runs as jovi_api, as that person and with the time limits", async () => {
    const db = testDb.openDb(1);

    const rows = await db.asCaller(userId, (query) =>
      query(
        "select current_user::text as role, current_setting('request.jwt.claims') as claims, current_setting('statement_timeout') as statement, current_setting('lock_timeout') as lock",
      ),
    );

    expect(rows).toEqual([
      { role: "jovi_api", claims: callerClaims(userId), statement: "10s", lock: "3s" },
    ]);
  });

  it("Given a call as one person, when the next call on the same connection is a timer's, then nothing of the person is left", async () => {
    const db = testDb.openDb(1);
    await db.asCaller(userId, (query) => query("select 1"));

    const rows = await db.asSystem((query) =>
      query("select current_setting('request.jwt.claims') as claims"),
    );

    expect(rows).toEqual([{ claims: "" }]);
  });

  it("Given a setup the database refuses, when the call runs, then the work's query never ran and the setup's own error comes back", async () => {
    const badLimits = { statementMs: Number.NaN, lockMs: 1 };
    const db = createPostgresDb(testDb.loginUrl, 1, badLimits);
    let answered = false;

    const call = db.asSystem(async (query) => {
      await query("select 1");
      answered = true;
    });

    await expect(call).rejects.toMatchObject({ code: "22023" });
    expect(answered).toBe(false);
    await db.close();
  });
});

// B844. Spec: agent-os/specs/2026-12-27-0230-lost-database
describe("a lost connection (real db, B844)", () => {
  it("Given a real database that ends the connection in the middle of the work, then the call gives 503 `internal_error`, and the next call works", async () => {
    const db = testDb.openDb(1);

    const lost = db.asSystem(async (query) => {
      const [row] = await query<{ pid: number }>("select pg_backend_pid() as pid");
      await testDb.admin`select pg_terminate_backend(${row?.pid ?? 0})`;
      await query("select 1");
    });
    await expect(lost).rejects.toMatchObject({ status: 503, code: "internal_error" });
    const next = await db.asSystem((query) => query("select 1 as n"));

    expect(next).toEqual([{ n: 1 }]);
  });

  it("Given a port where no database listens, when a call is made, then it gives 503 `internal_error`", async () => {
    const closed = createServer();
    await new Promise<void>((resolve) => closed.listen(0, "127.0.0.1", resolve));
    const { port } = closed.address() as AddressInfo;
    await new Promise((resolve) => closed.close(resolve));
    const db = createPostgresDb(`postgres://nobody:none@127.0.0.1:${port}/none`, 1);

    const call = db.asSystem((query) => query("select 1"));

    await expect(call).rejects.toMatchObject({
      status: 503,
      code: "internal_error",
      cause: { code: "ECONNREFUSED" },
    });
    await db.close();
  });
});
