import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkTarget } from "./target-guard.mjs";

const remote = "postgresql://loader:hunter2pw@db.example.com:5432/postgres";

describe("target guard", () => {
  it("allows a database url on localhost, 127.0.0.1, ::1 or a socket path", () => {
    const urls = [
      "postgresql://postgres:pw@localhost:5432/postgres",
      "postgresql://postgres:pw@127.0.0.1:5432/postgres",
      "postgresql://postgres:pw@[::1]:5432/postgres",
      "postgres:///postgres?host=/var/run/postgresql",
    ];

    const results = urls.map((url) => checkTarget(url, {}));

    for (const result of results) assert.equal(result.ok, true, JSON.stringify(result));
  });

  it("refuses a url on any other host with no LOAD_ALLOW_REMOTE_SEED and names the variable", () => {
    const result = checkTarget(remote, {});

    assert.equal(result.ok, false);
    assert.match(result.reason, /LOAD_ALLOW_REMOTE_SEED/);
  });

  it("allows a remote database url with LOAD_ALLOW_REMOTE_SEED=dev", () => {
    const result = checkTarget(remote, { LOAD_ALLOW_REMOTE_SEED: "dev" });

    assert.equal(result.ok, true);
  });

  it("refuses a remote database url with LOAD_ALLOW_REMOTE_SEED set to anything but dev", () => {
    const values = ["prod", "true", "1", "DEV", ""];

    const results = values.map((v) => checkTarget(remote, { LOAD_ALLOW_REMOTE_SEED: v }));

    for (const result of results) assert.equal(result.ok, false);
  });

  it("keeps the password out of the message for a refused url", () => {
    const result = checkTarget(remote, {});

    assert.equal(result.ok, false);
    assert.ok(!result.reason.includes("hunter2pw"), result.reason);
  });
});
