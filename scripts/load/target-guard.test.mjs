import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkBaseUrl, checkTarget } from "./target-guard.mjs";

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

  it("refuses a local url with hostaddr= (psql connects to that address) unless LOAD_ALLOW_REMOTE_SEED=dev", () => {
    const url = "postgresql://postgres:pw@localhost:5432/postgres?hostaddr=203.0.113.9";

    assert.equal(checkTarget(url, {}).ok, false);
    assert.equal(checkTarget(url, { LOAD_ALLOW_REMOTE_SEED: "dev" }).ok, true);
  });

  it("refuses a url with service= (the service file can name any host) unless LOAD_ALLOW_REMOTE_SEED=dev", () => {
    const url = "postgres:///postgres?service=prod";

    assert.equal(checkTarget(url, {}).ok, false);
    assert.equal(checkTarget(url, { LOAD_ALLOW_REMOTE_SEED: "dev" }).ok, true);
  });

  it("refuses a local url when PGHOSTADDR is set unless LOAD_ALLOW_REMOTE_SEED=dev", () => {
    const url = "postgres:///postgres?host=/var/run/postgresql";

    assert.equal(checkTarget(url, { PGHOSTADDR: "203.0.113.9" }).ok, false);
    assert.equal(
      checkTarget(url, { PGHOSTADDR: "203.0.113.9", LOAD_ALLOW_REMOTE_SEED: "dev" }).ok,
      true,
    );
  });

  it("refuses a local url when PGSERVICE is set unless LOAD_ALLOW_REMOTE_SEED=dev", () => {
    const url = "postgres:///postgres?host=/var/run/postgresql";

    assert.equal(checkTarget(url, { PGSERVICE: "prod" }).ok, false);
    assert.equal(checkTarget(url, { PGSERVICE: "prod", LOAD_ALLOW_REMOTE_SEED: "dev" }).ok, true);
  });
});

describe("base url guard", () => {
  const allowed = "https://api-dev.example.com, https://load.example.com:8443";

  it("allows a base url whose origin is in LOAD_ALLOWED_BASE_URLS", () => {
    const result = checkBaseUrl("https://api-dev.example.com/", allowed);

    assert.equal(result.ok, true);
  });

  it("refuses any base url when LOAD_ALLOWED_BASE_URLS is unset or empty and names the variable", () => {
    for (const list of [undefined, "", "  "]) {
      const result = checkBaseUrl("https://api-dev.example.com", list);

      assert.equal(result.ok, false);
      assert.match(result.reason, /LOAD_ALLOWED_BASE_URLS/);
    }
  });

  it("refuses a base url whose origin is not in LOAD_ALLOWED_BASE_URLS", () => {
    const urls = [
      "https://api-dev.example.com.evil.test",
      "http://api-dev.example.com",
      "https://load.example.com",
      "https://evil.test/?https://api-dev.example.com",
      "not a url",
      "file:///etc/passwd",
    ];

    for (const url of urls) assert.equal(checkBaseUrl(url, allowed).ok, false, url);
  });
});
