// Spec: agent-os/specs/2026-12-22-1230-backup-costs
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { downloadNote } from "./download.mjs";

const now = new Date("2026-12-22T03:30:00Z");
const names = [
  "frequent/20261222T000700Z.tar.gz",
  "daily/20261222T032200Z.tar.gz",
  "release/20261130T100000Z.tar.gz",
  "daily/20261101T032200Z.tar.gz",
  "monthly/2026-12.tar.gz",
];

describe("backup download size", () => {
  it("Given the backups of the last 30 days, when the daily backup ends, then it logs their number times the database size", () => {
    assert.equal(
      downloadNote(1e9, names, now),
      "backup download: about 3.0 GB in 30 days (3 backups)",
    );
  });

  it("Given 50 GB or more in 30 days, when the daily backup ends, then the line is a warning", () => {
    assert.match(downloadNote(17e9, names, now), /^::warning::backup download: about 51\.0 GB/);
    assert.doesNotMatch(downloadNote(16e9, names, now), /warning/);
  });
});
