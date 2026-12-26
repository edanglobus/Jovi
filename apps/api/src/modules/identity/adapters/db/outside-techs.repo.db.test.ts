// B652 on a real Postgres, where one pgTAP file can't go: the migrations on people already saved,
// and two calls at once.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b652.md
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { describe, expect, it } from "vitest";
import { startTestDb, untilWaiting } from "../../../../platform/testing";

// people_without_a_login, then outside_techs.
const FIRST_MIGRATION = "20261226220000";

describe("the migrations of B652", () => {
  it("Given two members saved before the migrations, when both run, then every person has `has_login` true and `login_id` their id, and nothing else of them changed", async () => {
    const old = await startTestDb({ stopBefore: FIRST_MIGRATION });
    try {
      const ids = [await old.signUp("+15125556101"), await old.signUp("+15125556102")];
      await old.admin`update identity.users set name = 'Ann' where id = ${ids[0] as string}`;
      const people = () => old.admin`
        select to_jsonb(u) - 'has_login' - 'login_id' as person from identity.users u order by id`;
      const before = [...(await people())];

      await old.migrateRest();

      const after = await old.admin`select id, has_login, login_id from identity.users order by id`;
      expect([...after]).toEqual(ids.sort().map((id) => ({ id, has_login: true, login_id: id })));
      expect([...(await people())]).toEqual(before);
    } finally {
      await old.stop();
    }
  });
});

describe("the door for B653", () => {
  it("Given a new name and phone, when two calls come at once, then the person is saved once and both get them", async () => {
    const db = await startTestDb();
    // Both connections of `admin` are busy with the two calls: this one watches them.
    const watcher = postgres(db.loginUrl, { max: 1, prepare: false });
    let letGo: () => void = () => undefined;
    try {
      const businessId = randomUUID();
      await db.admin`
        insert into identity.businesses (id, name, time_zone, default_tech_percent)
        values (${businessId}, 'Key Pro', 'America/Chicago', 40)`;
      const save = async (sql: postgres.Sql | postgres.TransactionSql, name: string) => {
        const [row] = await sql`
          select identity.outside_tech_to_send(${businessId}, null, ${name}, '+15125556110', null) as answer`;
        return row?.answer as { outcome: string; tech_id: string; name: string };
      };
      const gate = new Promise<void>((resolve) => {
        letGo = resolve;
      });
      // The first call holds what it locked until the second one waits for it.
      let saved: (pid: number) => void = () => undefined;
      let failed: (error: unknown) => void = () => undefined;
      const holding = new Promise<number>((resolve, reject) => {
        saved = resolve;
        failed = reject;
      });
      const first = db.admin.begin(async (tx) => {
        const [me] = await tx`select pg_backend_pid() as pid`;
        const answer = await save(tx, "Otis");
        saved(me?.pid as number);
        await gate;
        return answer;
      });
      first.catch(failed);
      const holderPid = await holding;

      const second = save(db.admin, "Otis Reed");
      second.catch(() => undefined);
      await untilWaiting(watcher, holderPid, 1);
      letGo();
      const answers = await Promise.all([first, second]);

      const [count] = await db.admin`
        select (select count(*)::int from identity.outside_techs) as saved,
               (select count(*)::int from identity.users where not has_login) as people`;
      expect(answers[1]).toEqual(answers[0]);
      expect(answers[0]).toMatchObject({ outcome: "ok", name: "Otis" });
      expect(count).toEqual({ saved: 1, people: 1 });
    } finally {
      letGo();
      await watcher.end({ timeout: 5 });
      await db.stop();
    }
  });
});
