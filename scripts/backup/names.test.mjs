// Spec: agent-os/specs/2026-12-22-1935-off-site-backups
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { codeName, databaseName, monthlyName, newestFull } from "./names.mjs";

const at = new Date("2026-12-22T09:30:15.123Z");

describe("backup names", () => {
  it("Given a kind and a time, when the object is named, then the name sorts by time and starts with the kind's prefix", () => {
    assert.equal(databaseName("frequent", at), "frequent/20261222T093015Z.tar.gz");
    assert.equal(monthlyName(at), "monthly/2026-12.tar.gz");
    assert.equal(codeName(at), "code/20261222T093015Z.bundle");
    assert.ok(databaseName("daily", at) < databaseName("daily", new Date("2027-01-01T00:00:00Z")));
  });

  it("Given names of several kinds, when the newest full backup is picked, then monthly, files and code never count and one older than the limit fails", () => {
    const names = [
      "frequent/20261222T080700Z.tar.gz",
      "release/20261222T090000Z.tar.gz",
      "daily/20261222T032200Z.tar.gz",
      "monthly/2026-12.tar.gz",
      "code/20261222T092000Z.bundle",
      "files/2026-12/job-media/x@1",
    ];

    assert.equal(newestFull(names, at, 26), "release/20261222T090000Z.tar.gz");
    assert.throws(
      () => newestFull(names, new Date("2026-12-24T09:00:00Z"), 26),
      /48 hours old \(limit 26\)/,
    );
    assert.throws(() => newestFull(["monthly/2026-12.tar.gz"], at, 26), /no database backup/);
  });
});
