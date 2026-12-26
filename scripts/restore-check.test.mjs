// Spec: agent-os/specs/2026-12-15-1110-restore-test, agent-os/specs/2026-12-18-2231-re-erase-after-restore,
// agent-os/specs/2026-12-22-1601-restore-reerase-people,
// agent-os/specs/2026-12-22-1806-restore-closed-businesses,
// agent-os/specs/2026-12-22-2105-restore-login-wiped,
// agent-os/specs/2026-12-26-1810-unreadable-answers (B742)
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { pgEnv } from "./db-smoke.mjs";

// Loaded per test, so a missing module fails each test with its own reason.
const restoreCheck = () => import("./restore-check.mjs");

const files = ["20260101000000_one.sql", "20260102000000_two.sql"];
const bizA = "00000000-0000-0000-0000-00000001830a";
const bizB = "00000000-0000-0000-0000-00000001830b";
const settlementId = "00000000-0000-0000-0000-000000018351";
const databaseUrl = "postgresql://postgres.abcdefghijklmnop:hunter2pw@db.example.com:5432/postgres";

/** What the source looked like when it was dumped. */
function manifest(over = {}) {
  return {
    migrations: ["20260101000000", "20260102000000"],
    tables: { "identity.businesses": 2, "ledger.entries": 4, "ledger.settlements": 1 },
    ledger: { [bizA]: { count: 3, cents: 6300 }, [bizB]: { count: 1, cents: 7700 } },
    ...over,
  };
}

/** The restored copy, equal to the manifest; pass overrides to break one thing. */
function restored(over = {}) {
  return {
    ...manifest(),
    settlements: [
      {
        id: settlementId,
        amount_cents: 3300,
        entry_count: 2,
        entries_cents: 3300,
        entries_count: 2,
      },
    ],
    // Listed (erased) customers in the copy: what each still holds, as counts only.
    erased: [],
    // Listed member erases and deleted accounts in the copy (B357), counts only too.
    erased_members: [],
    deleted_accounts: [],
    // Listed closed businesses in the copy (B386).
    closed_businesses: [],
    ...over,
  };
}

async function check({ man = manifest(), copy = restored(), read, reErased } = {}) {
  const { runCheck } = await restoreCheck();
  const out = [];
  const code = await runCheck({
    manifest: man,
    files,
    read: read ?? (async () => copy),
    log: (line) => out.push(line),
    env: { DATABASE_URL: databaseUrl },
    reErased,
  });
  return { code, out: out.join("\n") };
}

describe("restore check", () => {
  it("Given a restored copy equal to the manifest, when the check runs, then it passes and prints one ok line per check (migrations, row counts, ledger sums, settlements, erased)", async () => {
    const { code, out } = await check();

    assert.equal(code, 0);
    assert.deepEqual(out.split("\n"), [
      "ok migrations",
      "ok row counts",
      "ok ledger sums",
      "ok settlements",
      "ok erased: 0 customers, 0 members, 0 accounts, 0 businesses",
    ]);
  });

  it("Given a migration file missing from the restored history, when the check runs, then the migrations check fails and names the version", async () => {
    const history = ["20260101000000"];

    const { code, out } = await check({
      man: manifest({ migrations: history }),
      copy: restored({ migrations: history }),
    });

    assert.equal(code, 1);
    assert.match(out, /^fail migrations\b.*20260102000000/m);
  });

  it("Given a restored history that differs from the manifest's, when the check runs, then the migrations check fails and names the extra or missing versions", async () => {
    const copy = restored({ migrations: ["20260101000000", "20260102000000", "20260103000000"] });
    const man = manifest({ migrations: ["20260101000000", "20260102000000", "20251231000000"] });

    const { code, out } = await check({ man, copy });

    assert.equal(code, 1);
    assert.match(out, /^fail migrations\b.*20260103000000/m);
    assert.match(out, /^fail migrations\b.*20251231000000/m);
  });

  it("Given a table whose restored row count differs from the manifest, when the check runs, then the row counts check fails and names the table with both counts", async () => {
    const copy = restored({
      tables: { "identity.businesses": 2, "ledger.entries": 3, "ledger.settlements": 1 },
    });

    const { code, out } = await check({ copy });

    assert.equal(code, 1);
    assert.match(out, /^fail row counts\b.*ledger\.entries.*\b4\b.*\b3\b/m);
    assert.doesNotMatch(out, /^fail row counts\b.*identity\.businesses/m);
  });

  it("Given a table in the manifest that is missing in the restored copy, or the other way round, when the check runs, then the row counts check fails and names the table", async () => {
    const copy = restored({
      tables: { "identity.businesses": 2, "ledger.entries": 4, "jobs.jobs": 4 },
    });

    const { code, out } = await check({ copy });

    assert.equal(code, 1);
    assert.match(out, /^fail row counts\b.*ledger\.settlements/m);
    assert.match(out, /^fail row counts\b.*jobs\.jobs/m);
  });

  it("Given a business whose restored ledger entry count or cents sum differs from the manifest, when the check runs, then the ledger check fails and names the business with both numbers", async () => {
    const copy = restored({
      ledger: { [bizA]: { count: 3, cents: 5100 }, [bizB]: { count: 0, cents: 0 } },
    });

    const { code, out } = await check({ copy });

    assert.equal(code, 1);
    assert.match(out, new RegExp(`^fail ledger sums\\b.*${bizA}.*\\b6300\\b.*\\b5100\\b`, "m"));
    assert.match(out, new RegExp(`^fail ledger sums\\b.*${bizB}.*\\b1\\b.*\\b0\\b`, "m"));
  });

  it("Given a settlement whose amount_cents or entry_count differs from its entries, when the check runs, then the settlements check fails and names the settlement", async () => {
    const copy = restored({
      settlements: [
        {
          id: settlementId,
          amount_cents: 3300,
          entry_count: 2,
          entries_cents: 4500,
          entries_count: 1,
        },
      ],
    });

    const { code, out } = await check({ copy });

    assert.equal(code, 1);
    assert.match(out, new RegExp(`^fail settlements\\b.*${settlementId}`, "m"));
  });

  it("Given an empty database (zero businesses, zero entries) on both sides, when the check runs, then it passes; zero is a real count, not a skip", async () => {
    const empty = {
      tables: { "identity.businesses": 0, "ledger.entries": 0, "ledger.settlements": 0 },
      ledger: {},
    };

    const { code, out } = await check({
      man: manifest(empty),
      copy: restored({ ...empty, settlements: [] }),
    });

    assert.equal(code, 0);
    assert.deepEqual(out.split("\n"), [
      "ok migrations",
      "ok row counts",
      "ok ledger sums",
      "ok settlements",
      "ok erased: 0 customers, 0 members, 0 accounts, 0 businesses",
    ]);
    assert.doesNotMatch(out, /skip/i);
  });

  it('Given a manifest taken before and after the dump that differ, when the dump step compares them, then it fails with "source changed, run again"', async () => {
    const { assertSameSource } = await restoreCheck();
    const before = manifest();
    const after = manifest({ ledger: { ...manifest().ledger, [bizB]: { count: 2, cents: 9900 } } });

    const compare = () => assertSameSource(before, after);

    assert.throws(compare, /source changed, run again/);
    assert.doesNotThrow(() => assertSameSource(manifest(), manifest()));
  });

  it("Given any check fails or throws, when the output is read, then no url, password or row value appears in it, only names and numbers", async () => {
    const rowValue = "+15551118300";
    const failing = await check({
      copy: restored({
        ledger: { [bizA]: { count: 2, cents: 1 }, [bizB]: { count: 1, cents: 7700 } },
      }),
    });
    const throwing = await check({
      read: async () => {
        throw new Error(
          `could not read ${databaseUrl}: duplicate key value, Key (phone)=(${rowValue}) already exists`,
        );
      },
    });

    for (const { code, out } of [failing, throwing]) {
      assert.equal(code, 1);
      assert.doesNotMatch(out, /hunter2pw/);
      assert.doesNotMatch(out, /db\.example\.com/);
      assert.doesNotMatch(out, /postgresql:\/\//);
      assert.ok(!out.includes(rowValue), "a row value was printed");
    }
  });

  it("Given the check fails, when it exits, then the exit code is not zero and the first failed check is printed as a `::error::` line", async () => {
    const copy = restored({
      migrations: ["20260101000000"],
      ledger: { [bizA]: { count: 3, cents: 1 }, [bizB]: { count: 1, cents: 7700 } },
    });

    const { code, out } = await check({ copy });

    assert.notEqual(code, 0);
    const errors = out.split("\n").filter((line) => line.startsWith("::error::"));
    assert.ok(errors.length >= 1, "no ::error:: line");
    assert.match(errors[0], /migrations/);
    assert.doesNotMatch(errors[0], /ledger sums/);
  });

  it("Given a database url, when it is turned into psql settings, then the settings come from `pgEnv` of `db-smoke.mjs` (reused) and the url is never in argv", async () => {
    const { psqlSettings } = await restoreCheck();
    const settings = psqlSettings(databaseUrl);

    for (const [name, value] of Object.entries(pgEnv(databaseUrl))) {
      assert.equal(settings.env[name], value, name);
    }
    const argv = settings.args.join(" ");
    assert.ok(!argv.includes(databaseUrl));
    assert.doesNotMatch(argv, /hunter2pw|db\.example\.com|postgresql:/);
    const code = readFileSync(new URL("./restore-check.mjs", import.meta.url), "utf8");
    assert.match(code, /import \{[^}]*\bpgEnv\b[^}]*\} from "\.\/db-smoke\.mjs"/);
  });

  it("Given a database password shorter than 8 characters, when a read error is printed, then ordinary words are not blanked out", async () => {
    const { runCheck } = await restoreCheck();
    const out = [];

    const code = await runCheck({
      manifest: manifest(),
      files,
      read: async () => {
        throw new Error("could not read: connection refused");
      },
      log: (line) => out.push(line),
      env: { DATABASE_URL: "postgresql://postgres:on@db.example.com:5432/postgres" },
    });

    assert.equal(code, 1);
    assert.match(out.join("\n"), /connection refused/);
  });

  it("Given psql fails while the manifest is read, when manifest mode ends, then it exits 1 with one redacted `::error::` line and no stack", async () => {
    const { writeManifest } = await restoreCheck();
    const out = [];
    let written = false;

    const code = await writeManifest({
      read: async () => {
        throw new Error(
          `psql: error: connection to server at "db.example.com" failed for ${databaseUrl}: password hunter2pw`,
        );
      },
      write: () => {
        written = true;
      },
      log: (line) => out.push(line),
      env: { DATABASE_URL: databaseUrl },
    });

    const text = out.join("\n");
    assert.equal(code, 1);
    assert.equal(written, false);
    assert.match(text, /^::error::manifest\b/m);
    assert.doesNotMatch(text, /hunter2pw|db\.example\.com|postgresql:\/\//);
    assert.doesNotMatch(text, /^\s+at /m);
  });
});

/** A listed customer in the copy: counts of personal columns and jobs that still hold data. */
function listed(customerId, { personal = 0, jobs = 0, open = 0 } = {}) {
  return {
    business_id: bizA,
    customer_id: customerId,
    personal_columns: personal,
    unclean_jobs: jobs,
    open_jobs: open,
  };
}

/**
 * A listed member erase in the copy: live memberships from before the erase, and what is left of a
 * login the erase wiped (B412): personal columns (name, phone, username, auth phone) and logins. The
 * query answers 0 for both when login_wiped is not true or a newer membership keeps the login.
 */
function listedMember(userId, { memberships = 0, personal = 0, logins = 0 } = {}) {
  return {
    business_id: bizA,
    user_id: userId,
    live_memberships: memberships,
    personal_columns: personal,
    logins,
  };
}

/** A listed deleted account in the copy: personal columns (name, phone, username, auth phone), logins and live memberships. */
function listedAccount(userId, { personal = 0, logins = 0, memberships = 0 } = {}) {
  return {
    user_id: userId,
    personal_columns: personal,
    logins,
    live_memberships: memberships,
  };
}

describe("restore check: erased customers", () => {
  it("Given a copy where a listed customer still has a phone, name, email or last address, or a job with its address, when the check runs, then the erased check fails and names only counts and ids, never a value", async () => {
    const withPhone = "00000000-0000-0000-0000-0000000230f1";
    const withJob = "00000000-0000-0000-0000-0000000230f2";
    const clean = "00000000-0000-0000-0000-0000000230f3";
    const rowValue = "+15552301001";

    const { code, out } = await check({
      copy: restored({
        erased: [listed(withPhone, { personal: 4 }), listed(withJob, { jobs: 1 }), listed(clean)],
      }),
    });

    assert.equal(code, 1);
    const lines = out.split("\n").filter((line) => /^(ok|fail) erased\b/.test(line));
    assert.equal(lines.length, 1, out);
    assert.match(lines[0], /^fail erased: /);
    assert.ok(lines[0].includes(withPhone), "the customer with a phone is not named");
    assert.ok(lines[0].includes(withJob), "the customer with a job address is not named");
    assert.ok(!lines[0].includes(clean), "a clean customer is named");
    assert.match(out, /^::error::fail erased: /m);
    assert.ok(!out.includes(rowValue), "a row value was printed");
    // Only ids, counts and plain words: no quoted text or @, as a value would bring.
    assert.doesNotMatch(lines[0], /["'@]/);
  });

  it("Given a copy where a listed customer has an open job, when it is checked, then the erased check fails and names only ids and counts", async () => {
    const withOpenJobs = "00000000-0000-0000-0000-0000000742f1";
    const clean = "00000000-0000-0000-0000-0000000742f2";

    const { code, out } = await check({
      copy: restored({ erased: [listed(withOpenJobs, { open: 3 }), listed(clean)] }),
    });

    assert.equal(code, 1, out);
    const line = out.split("\n").find((text) => /^fail erased: /.test(text)) ?? "";
    assert.match(
      line,
      new RegExp(`customer ${withOpenJobs} of business ${bizA} [^;]*\\b3 open jobs\\b`),
    );
    assert.ok(!line.includes(clean), "a clean customer is named");
    // Only ids, counts and plain words: no quoted text or @, as a value would bring.
    assert.doesNotMatch(line, /["'@]/);
  });

  it("Given a copy with more job events, month stats or board changes than the manifest, when it is checked, then the row counts pass; with fewer, they fail", async () => {
    const grown = ["jobs.job_events", "analytics.monthly_stats", "jobs.board_changes"];

    for (const table of grown) {
      const man = manifest({ tables: { ...manifest().tables, [table]: 2 } });
      const withRows = (rows) => restored({ tables: { ...manifest().tables, [table]: rows } });

      const more = await check({ man, copy: withRows(3) });
      // Even after a replay that erased a person, which lets some tables shrink.
      const fewer = await check({ man, copy: withRows(1), reErased: 1 });

      assert.equal(more.code, 0, `${table}: ${more.out}`);
      assert.match(more.out, /^ok row counts$/m);
      assert.equal(fewer.code, 1, table);
      assert.match(
        fewer.out,
        new RegExp(`^fail row counts: ${table} manifest 2, restored 1$`, "m"),
      );
    }
  });

  it("Given a copy where every listed customer, member and account is clean, when the check runs, then it prints one ok line for erased with the four counts, zeros included", async () => {
    const three = ["01", "02", "03"].map((n) => listed(`00000000-0000-0000-0000-0000000230${n}`));
    const two = ["11", "12"].map((n) => listedMember(`00000000-0000-0000-0000-0000003570${n}`));
    const one = [listedAccount("00000000-0000-0000-0000-000035700021")];

    const some = await check({
      copy: restored({
        erased: three,
        erased_members: two,
        deleted_accounts: one,
        closed_businesses: [{ business_id: bizA, still_open: false }],
      }),
    });
    const none = await check({
      copy: restored({ erased: [], erased_members: [], deleted_accounts: [] }),
    });

    assert.equal(some.code, 0, some.out);
    assert.deepEqual(
      some.out.split("\n").filter((line) => /erased/.test(line)),
      ["ok erased: 3 customers, 2 members, 1 accounts, 1 businesses"],
    );
    assert.equal(none.code, 0, none.out);
    assert.deepEqual(
      none.out.split("\n").filter((line) => /erased/.test(line)),
      ["ok erased: 0 customers, 0 members, 0 accounts, 0 businesses"],
    );
  });

  it("Given a copy where a listed account still has a name, phone, username, login or live membership, or a listed member erase still has a live membership from before it, when the check runs, then the erased check fails and names only counts and ids, never a value", async () => {
    const withName = "00000000-0000-0000-0000-000035700031";
    const withLogin = "00000000-0000-0000-0000-000035700032";
    const withMembership = "00000000-0000-0000-0000-000035700033";
    const cleanAccount = "00000000-0000-0000-0000-000035700034";
    const liveMember = "00000000-0000-0000-0000-000035700041";
    const cleanMember = "00000000-0000-0000-0000-000035700042";
    const rowValue = "+15553570011";

    const { code, out } = await check({
      copy: restored({
        deleted_accounts: [
          listedAccount(withName, { personal: 3 }),
          listedAccount(withLogin, { logins: 1 }),
          listedAccount(withMembership, { memberships: 1 }),
          listedAccount(cleanAccount),
        ],
        erased_members: [listedMember(liveMember, { memberships: 1 }), listedMember(cleanMember)],
      }),
    });

    assert.equal(code, 1);
    const lines = out.split("\n").filter((line) => /^(ok|fail) erased\b/.test(line));
    assert.equal(lines.length, 1, out);
    assert.match(lines[0], /^fail erased: /);
    for (const id of [withName, withLogin, withMembership, liveMember]) {
      assert.ok(lines[0].includes(id), `${id} is not named`);
    }
    for (const id of [cleanAccount, cleanMember]) {
      assert.ok(!lines[0].includes(id), `clean ${id} is named`);
    }
    assert.match(out, /^::error::fail erased: /m);
    assert.ok(!out.includes(rowValue), "a row value was printed");
    // Only ids, counts and plain words: no quoted text or @, as a value would bring.
    assert.doesNotMatch(lines[0], /["'@]/);
  });

  it("Given a replay that erased people again and deleted logins, filters or settings rows, when the row count check runs, then those tables may hold fewer rows and the two identity lists more, and every other table must match", async () => {
    const man = manifest({
      tables: {
        ...manifest().tables,
        "identity.users": 5,
        "identity.user_logins": 3,
        "jobs.saved_filters": 2,
        "messaging.settings": 2,
        "identity.erased_members": 1,
        "identity.deleted_accounts": 0,
      },
    });
    const replayed = {
      ...man.tables,
      "identity.user_logins": 2,
      "jobs.saved_filters": 1,
      "messaging.settings": 1,
      "identity.erased_members": 2,
      "identity.deleted_accounts": 1,
    };

    const fine = await check({ man, copy: restored({ tables: replayed }), reErased: 2 });
    const fewerUsers = await check({
      man,
      copy: restored({ tables: { ...replayed, "identity.users": 4 } }),
      reErased: 2,
    });
    const moreLogins = await check({
      man,
      copy: restored({ tables: { ...replayed, "identity.user_logins": 4 } }),
      reErased: 2,
    });
    const fewerListed = await check({
      man,
      copy: restored({ tables: { ...replayed, "identity.erased_members": 0 } }),
      reErased: 2,
    });

    assert.equal(fine.code, 0, fine.out);
    assert.match(fine.out, /^ok row counts$/m);
    assert.match(fewerUsers.out, /^fail row counts\b.*identity\.users\b/m);
    assert.match(moreLogins.out, /^fail row counts\b.*identity\.user_logins\b/m);
    assert.match(fewerListed.out, /^fail row counts\b.*identity\.erased_members\b/m);
  });

  it("Given a copy where the replay erased no one (re-erase count 0 or unknown), when the row count check runs, then fewer logins, filters, settings, places, quiet hours or push tokens than the manifest fail", async () => {
    const shrinkable = [
      "identity.user_logins",
      "identity.email_codes",
      "identity.member_notes",
      "identity.time_off",
      "jobs.saved_filters",
      "jobs.picked_places",
      "messaging.settings",
      "messaging.quiet_hours",
      "messaging.push_tokens",
    ];
    const man = manifest({
      tables: { ...manifest().tables, ...Object.fromEntries(shrinkable.map((t) => [t, 3])) },
    });

    for (const table of shrinkable) {
      const copy = restored({ tables: { ...man.tables, [table]: 2 } });
      for (const reErased of [0, undefined]) {
        const { code, out } = await check({ man, copy, reErased });
        assert.equal(code, 1, `${table} with re-erase ${reErased}: ${out}`);
        assert.ok(
          new RegExp(
            `^fail row counts\\b.*${table.replace(".", "\\.")} manifest 3, restored 2`,
            "m",
          ).test(out),
          `${table} drop is not named: ${out}`,
        );
      }
      const replayed = await check({ man, copy, reErased: 1 });
      assert.equal(replayed.code, 0, `${table} with re-erase 1: ${replayed.out}`);
    }
  });

  it("Given `restore-check.mjs check <manifest>`, when a re_erase_count file from erased.sh sits next to the manifest, then it counts members and accounts, never customers or businesses", async () => {
    const { reErasedNextTo } = await restoreCheck();
    const dir = mkdtempSync(join(tmpdir(), "restore-check-"));
    try {
      const manifestPath = join(dir, "manifest.json");
      assert.equal(reErasedNextTo(manifestPath), 0);
      for (const [text, people] of [
        ["customers=9 members=1 accounts=2 businesses=3\n", 3],
        ["customers=0 members=0 accounts=0 businesses=1\n", 0],
        ["customers=3 members=0 accounts=0 businesses=0\n", 0],
      ]) {
        writeFileSync(join(dir, "re_erase_count"), text);
        assert.equal(reErasedNextTo(manifestPath), people, text);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /** Checks a copy that lost one login, with this text in re_erase_count (null: no file). */
  async function checkFewerLogins(countFile) {
    const { reErasedNextTo } = await restoreCheck();
    const dir = mkdtempSync(join(tmpdir(), "restore-check-"));
    try {
      if (countFile !== null) writeFileSync(join(dir, "re_erase_count"), countFile);
      const tables = { ...manifest().tables, "identity.user_logins": 3 };
      return await check({
        man: manifest({ tables }),
        copy: restored({ tables: { ...tables, "identity.user_logins": 2 } }),
        reErased: reErasedNextTo(join(dir, "manifest.json")),
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  const fewerLogins = /^fail row counts\b.*identity\.user_logins manifest 3, restored 2/m;

  it("Given a replay that erased only customers or closed only businesses, when the row count check runs, then a table with fewer rows than the manifest fails", async () => {
    for (const counts of [
      "customers=2 members=0 accounts=0 businesses=0\n",
      "customers=0 members=0 accounts=0 businesses=2\n",
    ]) {
      const { code, out } = await checkFewerLogins(counts);
      assert.equal(code, 1, counts);
      assert.match(out, fewerLogins);
    }
  });

  it("Given a replay that erased a member or an account, when the row count check runs, then the tables a replay deletes from may hold fewer rows", async () => {
    for (const counts of [
      "customers=0 members=1 accounts=0 businesses=0\n",
      "customers=0 members=0 accounts=1 businesses=0\n",
    ]) {
      const { code, out } = await checkFewerLogins(counts);
      assert.equal(code, 0, out);
    }
  });

  it("Given a re_erase_count file that is missing or not in the four counts form, when the check reads it, then no table may hold fewer rows", async () => {
    for (const counts of [null, "3\n", "customers=1 members=x accounts=1 businesses=1\n"]) {
      const { code, out } = await checkFewerLogins(counts);
      assert.equal(code, 1, String(counts));
      assert.match(out, fewerLogins);
    }
  });
});

describe("restore check: closed businesses", () => {
  it("Given a copy where a listed business is still open, when the check runs, then the erased check fails and names only its id", async () => {
    const { code, out } = await check({
      copy: restored({
        closed_businesses: [
          { business_id: bizA, still_open: true },
          { business_id: bizB, still_open: false },
        ],
      }),
    });

    assert.equal(code, 1);
    assert.match(out, new RegExp(`^fail erased: business ${bizA} is still open$`, "m"));
    assert.ok(!out.includes(bizB), "a closed business is named");
  });

  it("Given a clean copy, when the check runs, then `identity.closed_businesses` may hold more rows than the manifest, never fewer", async () => {
    const man = manifest({ tables: { "identity.closed_businesses": 1 } });

    const more = await check({
      man,
      copy: restored({ tables: { "identity.closed_businesses": 2 } }),
    });
    const fewer = await check({
      man,
      copy: restored({ tables: { "identity.closed_businesses": 0 } }),
      reErased: 1,
    });

    assert.equal(more.code, 0, more.out);
    assert.match(fewer.out, /^fail row counts\b.*identity\.closed_businesses\b/m);
  });
});

describe("restore check: login wiped", () => {
  it("Given a row with login_wiped true and a copy where the person still has a name, phone, username, email login or auth phone, when the check runs, then the erased check fails and names only ids and counts", async () => {
    const withColumns = "00000000-0000-0000-0000-000041200001";
    const withLogin = "00000000-0000-0000-0000-000041200002";
    const clean = "00000000-0000-0000-0000-000041200003";

    const { code, out } = await check({
      copy: restored({
        erased_members: [
          listedMember(withColumns, { personal: 4 }),
          listedMember(withLogin, { logins: 1 }),
          listedMember(clean),
        ],
      }),
    });

    assert.equal(code, 1, out);
    const line = out.split("\n").find((text) => /^fail erased: /.test(text)) ?? "";
    assert.match(line, new RegExp(`member ${withColumns} of business ${bizA} [^;]*\\b4\\b`));
    assert.match(line, new RegExp(`member ${withLogin} of business ${bizA} [^;]*\\b1\\b`));
    assert.ok(!line.includes(clean), "a clean member is named");
    // Only ids, counts and plain words: no quoted text or @, as a value would bring.
    assert.doesNotMatch(line, /["'@]/);
  });
});

describe("restore runbook", () => {
  it("Given the runbook in `infra/README.md`, when it is read, then it says what login_wiped means and how to fill in a row without an answer", () => {
    const readme = readFileSync(new URL("../infra/README.md", import.meta.url), "utf8");

    const runbook = readme.split(/^## /m).find((part) => part.startsWith("Restore runbook")) ?? "";
    const about = runbook.slice(Math.max(runbook.indexOf("login_wiped"), 0));

    assert.match(runbook, /login_wiped/);
    assert.match(about, /`t`[^.]*\blogin\b/);
    assert.match(about, /`f`/);
    assert.match(about, /\bfill/i);
    assert.match(runbook, /erased_members\.csv/);
  });

  it("Given the runbook in `infra/README.md`, when it is read, then it names closed_businesses.csv, says to migrate the copy first, how to keep a reopened business open, and to run the backfill once after the deploy", () => {
    const readme = readFileSync(new URL("../infra/README.md", import.meta.url), "utf8");

    const runbook = readme.split(/^## /m).find((part) => part.startsWith("Restore runbook")) ?? "";

    assert.match(runbook, /closed_businesses\.csv/);
    const migrate = runbook.search(/pending migrations/i);
    assert.ok(migrate >= 0 && migrate < runbook.search(/erased\.sh apply/), "migrate is not first");
    assert.match(runbook, /delete from identity\.closed_businesses where business_id/);
    assert.match(runbook, /select identity\.backfill_closed_businesses\(\)/);
  });

  it("Given the runbook in `infra/README.md`, when it is read, then it says to export the newest lists folder before any restore and to apply it and run the check before switching over", () => {
    const readme = readFileSync(new URL("../infra/README.md", import.meta.url), "utf8");

    const start = readme.search(/^## Restore runbook/m);
    assert.ok(start >= 0, "no `## Restore runbook` section in infra/README.md");
    const rest = readme.slice(start + 3);
    const end = rest.search(/^## /m);
    const runbook = end < 0 ? rest : rest.slice(0, end);
    const at = (pattern) => runbook.search(pattern);

    assert.match(runbook, /newest lists folder/i);
    assert.match(runbook, /before any restore/i);
    for (const file of [
      "erased_customers.csv",
      "erased_members.csv",
      "deleted_accounts.csv",
      "closed_businesses.csv",
    ]) {
      assert.ok(runbook.includes(file), `the runbook does not name ${file}`);
    }
    assert.ok(at(/erased\.sh export/) >= 0, "no `erased.sh export` step");
    assert.ok(at(/erased\.sh apply/) > at(/erased\.sh export/), "apply is not after export");
    assert.ok(
      at(/restore-check\.mjs check/) > at(/erased\.sh apply/),
      "the check is not after apply",
    );
    assert.ok(
      at(/switch(ing)? over/i) > at(/restore-check\.mjs check/),
      "switching over is not last",
    );
  });
});

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

/**
 * Fake psql and pg_dump on PATH: they log each call and answer like a Postgres 17 source whose
 * sessions report transaction_read_only as `readOnly`. Any other psql call fails with `fail`.
 */
function fakeTools({ readOnly = "on", fail = "" } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "jovi-restore-fake-"));
  const calls = join(dir, "calls.log");
  writeFileSync(
    join(dir, "psql"),
    `#!/bin/sh
echo "psql $*" >> "${calls}"
case "$*" in
  *"create database"*) exit 0 ;;
  *transaction_read_only*) echo "${readOnly}"; exit 0 ;;
  *server_version_num*) echo 170002; exit 0 ;;
esac
printf '%b\n' ${JSON.stringify(fail)} >&2
exit 3
`,
  );
  writeFileSync(
    join(dir, "pg_dump"),
    `#!/bin/sh
echo "pg_dump $*" >> "${calls}"
[ "$1" = "--version" ] && echo "pg_dump (PostgreSQL) 17.2" && exit 0
exit 1
`,
  );
  chmodSync(join(dir, "psql"), 0o755);
  chmodSync(join(dir, "pg_dump"), 0o755);
  const called = () => (existsSync(calls) ? readFileSync(calls, "utf8") : "");
  return { dir, called, done: () => rmSync(dir, { recursive: true, force: true }) };
}

function runScript(script, args, { tools, env = {} }) {
  const { NODE_TEST_CONTEXT, DATABASE_URL, ...base } = process.env;
  const result = spawnSync("bash", [script, ...args], {
    cwd: repoRoot,
    encoding: "utf8",
    env: { ...base, PATH: `${tools.dir}:${process.env.PATH}`, PGHOST: "/nowhere", ...env },
  });
  return { code: result.status, out: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}

describe("restore scripts (fake psql, no database)", () => {
  it("Given a DATABASE_URL that is not a url, when dump.sh starts, then it stops before any connection with a fixed message that does not print the value", () => {
    const tools = fakeTools();
    const out = join(tools.dir, "dump");
    try {
      const bad = "not a url hunter2secret";

      const pgEnv = spawnSync("node", ["scripts/restore-check.mjs", "pg-env"], {
        cwd: repoRoot,
        encoding: "utf8",
        env: { ...process.env, DATABASE_URL: bad },
      });
      const dump = runScript("scripts/restore/dump.sh", [out], {
        tools,
        env: { DATABASE_URL: bad },
      });

      assert.equal(pgEnv.status, 1);
      assert.equal(pgEnv.stdout, "");
      assert.match(pgEnv.stderr, /DATABASE_URL is not a valid url/);
      assert.doesNotMatch(`${pgEnv.stdout}${pgEnv.stderr}`, /hunter2secret|\n\s+at /);
      assert.notEqual(dump.code, 0);
      assert.doesNotMatch(dump.out, /hunter2secret/);
      assert.equal(tools.called(), "", "dump.sh connected after a bad url");
    } finally {
      tools.done();
    }
  });

  it("Given a source whose sessions are not read-only (a pooler that drops PGOPTIONS), when dump.sh connects, then it fails before dumping", () => {
    const tools = fakeTools({ readOnly: "off" });
    const out = join(tools.dir, "dump");
    try {
      const { code, out: log } = runScript("scripts/restore/dump.sh", [out], { tools });

      assert.notEqual(code, 0);
      assert.match(log, /::error::.*not read-only/);
      assert.doesNotMatch(tools.called(), /pg_dump --no-owner/);
      assert.ok(!existsSync(join(out, "manifest.before.json")), "a manifest was written");
    } finally {
      tools.done();
    }
  });

  it("Given a restore error whose first line quotes a row value in double or single quotes, when restore.sh prints it, then the quoted values are blanked and only ERROR lines are shown", () => {
    const rowValue = "+15551118300";
    const tools = fakeTools({
      fail: [
        `psql:/tmp/dump.sql:9: ERROR:  invalid input syntax for type integer: "${rowValue}"`,
        `LINE 1: insert into identity.users values ('${rowValue}');`,
        `DETAIL:  Key (phone)=(${rowValue}) already exists.`,
        `psql:/tmp/dump.sql:10: ERROR:  value '${rowValue}' is out of range`,
      ].join("\n"),
    });
    try {
      const { code, out } = runScript("scripts/restore/restore.sh", [tools.dir, "restored"], {
        tools,
      });

      assert.notEqual(code, 0);
      assert.match(out, /ERROR: {2}invalid input syntax for type integer: \*\*\*/);
      assert.match(out, /ERROR: {2}value \*\*\* is out of range/);
      assert.ok(!out.includes(rowValue), "a row value was printed");
      assert.doesNotMatch(out, /^LINE /m);
    } finally {
      tools.done();
    }
  });

  it("Given a dir holding a single quote, when erased.sh export or apply or restore.sh starts, then it stops before any psql call (the dir goes inside quotes in \\copy)", () => {
    const tools = fakeTools();
    const quoted = join(tools.dir, "it's");
    try {
      const runs = [
        runScript("scripts/restore/erased.sh", ["export", quoted], { tools }),
        runScript("scripts/restore/erased.sh", ["apply", "restored", quoted], { tools }),
        runScript("scripts/restore/restore.sh", [quoted, "restored"], { tools }),
      ];

      for (const { code, out } of runs) {
        assert.equal(code, 1, out);
        assert.match(out, /::error::.*must not contain a single quote/);
      }
      assert.equal(tools.called(), "", "a script called psql with a quoted dir");
      assert.ok(!existsSync(quoted), "export made the dir");
    } finally {
      tools.done();
    }
  });
});

describe("restore scripts: list files", () => {
  it("Given a dir with only some of the four list files, when `erased.sh apply` runs, then it fails before any psql call and names the missing files; with none it goes on", () => {
    const tools = fakeTools();
    const dir = join(tools.dir, "lists");
    mkdirSync(dir);
    const apply = () =>
      runScript("scripts/restore/erased.sh", ["apply", "restored", dir], { tools });
    try {
      apply();
      assert.match(tools.called(), /re_erase_counts/, "no lists: the copy's own are not used");
      const before = tools.called();

      writeFileSync(join(dir, "erased_customers.csv"), "business_id,customer_id,erased_at\n");
      writeFileSync(join(dir, "erased_members.csv"), "business_id,user_id,erased_at\n");
      const { code, out } = apply();

      assert.equal(code, 1, out);
      assert.match(out, /::error::.*deleted_accounts\.csv closed_businesses\.csv/);
      assert.equal(tools.called(), before, "psql ran with some lists missing");
    } finally {
      tools.done();
    }
  });
});

/** The text of one job (two-space key under `jobs:`), up to the next job. */
function jobText(workflow, name) {
  const jobs = workflow.slice(workflow.indexOf("\njobs:\n"));
  const start = jobs.search(new RegExp(`\\n  ${name}:\\n`));
  assert.ok(start >= 0, `no job ${name}`);
  const rest = jobs.slice(start + 1);
  const next = rest.slice(1).search(/\n {2}[a-z][a-z0-9_-]*:\n/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

/** Steps of a job, each from its `- ` line to the next. */
function stepsOf(job) {
  return job
    .slice(job.indexOf("steps:"))
    .split(/\n {6}- /)
    .slice(1);
}

function readWorkflow() {
  const path = new URL("../.github/workflows/restore-test.yml", import.meta.url);
  assert.ok(existsSync(path), ".github/workflows/restore-test.yml is missing");
  return readFileSync(path, "utf8");
}

describe("restore-test workflow", () => {
  it("Given restore-test.yml, when it is read, then it runs monthly on a schedule and by hand, and the scheduled job only dispatches the workflow on `develop` with `actions: write` and no secret", () => {
    const workflow = readWorkflow();

    const start = jobText(workflow, "start");

    assert.match(workflow, /schedule:\n\s+- cron: ["']17 6 1 \* \*["']/);
    assert.match(workflow, /workflow_dispatch:/);
    assert.match(start, /if: github\.event_name == 'schedule'/);
    assert.match(start, /permissions:\n\s+actions: write/);
    assert.match(start, /workflow run restore-test\.yml --ref develop/);
    assert.doesNotMatch(start, /secrets\.(?!GITHUB_TOKEN\b)/);
    assert.doesNotMatch(start, /environment:/);
  });

  it("Given restore-test.yml, when it is read, then the restore job runs only on `develop`, in environment `dev`, one run at a time, writing nothing in GitHub", () => {
    const workflow = readWorkflow();

    const job = jobText(workflow, "restore");

    assert.match(
      job,
      /if: github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/develop'/,
    );
    assert.match(job, /environment: dev\n/);
    assert.match(job, /concurrency:\n\s+group: restore-test\n\s+cancel-in-progress: false/);
    // id-token: the Google login. Nothing in GitHub may be written.
    assert.match(job, /permissions:\n\s+contents: read\n\s+id-token: write\n/);
    assert.equal(job.match(/: write\b/g).length, 1);
  });

  it("Given restore-test.yml, when it is read, then it restores the newest bucket backup with a read-only identity and never sees the dev url", () => {
    const workflow = readWorkflow();

    const steps = stepsOf(jobText(workflow, "restore"));
    const login = steps.find((step) => step.includes("google-github-actions/auth@"));

    assert.match(login, /service_account: backup-reader@/);
    assert.match(login, /create_credentials_file: false/);
    assert.ok(steps.some((step) => step.includes("scripts/backup/fetch.mjs")));
    assert.doesNotMatch(workflow, /DATABASE_URL/);
    assert.doesNotMatch(workflow, /^\s*set -[a-z]*x/m);
    assert.doesNotMatch(workflow, /actions\/upload-artifact|actions\/cache/);
    const cleanup = steps.find((step) => /rm -rf/.test(step));
    assert.ok(cleanup, "no step deletes the dump");
    assert.match(cleanup, /if: always\(\)/);
  });

  it("Given restore-test.yml, when it is read, then the temporary Postgres is a service container whose major version matches the tools, checked before the restore", () => {
    const workflow = readWorkflow();

    const job = jobText(workflow, "restore");
    const steps = stepsOf(job);
    const major = job.match(/services:\n\s+postgres:\n\s+image: postgres:(\d+)/)?.[1];
    const restoreAt = steps.findIndex((step) => step.includes("scripts/restore/restore.sh"));
    const checkAt = steps.findIndex((step) => step.includes("server_version"));

    assert.ok(major, "no postgres:<major> service container");
    assert.ok(checkAt >= 0, "no step reads the server_version");
    assert.ok(checkAt < restoreAt, "the version check runs after the restore");
    assert.match(steps[checkAt], new RegExp(`\\b${major}\\b|PG_MAJOR`));
    assert.match(steps[checkAt], /pg_dump --version/);
  });

  it("Given restore-test.yml, when it is read, then the self-test job runs `pnpm test:restore` on pull requests that change the restore scripts, with no secret", () => {
    const workflow = readWorkflow();

    const job = jobText(workflow, "self-test");

    assert.match(workflow, /pull_request:\n\s+paths:/);
    for (const path of [
      "scripts/restore/\\*\\*",
      "scripts/restore-check\\*",
      "\\.github/workflows/restore-test\\.yml",
    ]) {
      assert.match(workflow, new RegExp(`pull_request:[\\s\\S]*- ["']?${path}`));
    }
    assert.match(job, /pnpm test:restore/);
    assert.doesNotMatch(job, /secrets\./);
    assert.doesNotMatch(job, /environment:/);
  });

  it("Given restore-test.yml, when it is read, then the restore job checks out without keeping the git token (`persist-credentials: false`)", () => {
    const steps = stepsOf(jobText(readWorkflow(), "restore"));

    const checkout = steps.find((step) => step.startsWith("uses: actions/checkout@"));

    assert.ok(checkout, "no checkout step");
    assert.match(checkout, /with:\n\s+persist-credentials: false/);
  });
});

describe("restore permissions", () => {
  it("Given a dump of a source, when it is made, then every transaction only reads; the restore job never touches dev at all", () => {
    const dumpPath = new URL("./restore/dump.sh", import.meta.url);
    assert.ok(existsSync(dumpPath), "scripts/restore/dump.sh is missing");
    const dump = readFileSync(dumpPath, "utf8");
    // Every transaction on the source is read-only, so a stray write fails instead of landing.
    assert.match(dump, /read_only="begin isolation level repeatable read read only"/);
    const check = readFileSync(new URL("./restore-check.mjs", import.meta.url), "utf8");
    assert.match(check, /"begin isolation level repeatable read read only"/);
    assert.doesNotMatch(readWorkflow(), /DATABASE_URL|dump\.sh/);
  });

  it("Given a branch other than `develop`, when the restore job is started by hand, then it does not run and gets no `dev` secret", () => {
    const workflow = readWorkflow();

    const restoreJob = jobText(workflow, "restore");
    const others = workflow.replace(restoreJob, "");

    assert.match(restoreJob, /if: [^\n]*github\.ref == 'refs\/heads\/develop'/);
    assert.match(restoreJob, /environment: dev\n/);
    assert.doesNotMatch(others, /secrets\.(?!GITHUB_TOKEN\b)/);
    assert.doesNotMatch(others, /environment: dev/);
  });
});
