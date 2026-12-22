// Spec: agent-os/specs/2026-12-22-1935-off-site-backups
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fakeGcs } from "./fake-gcs.mjs";
import { createBucket } from "./gcs.mjs";

let gcs;
let dir;
let file;
const open = () =>
  createBucket({
    bucket: "b",
    endpoint: gcs.endpoint,
    token: async () => "token-hunter2",
    waitMs: 1,
  });

beforeEach(async () => {
  gcs = await fakeGcs({ pageSize: 2 });
  dir = mkdtempSync(join(tmpdir(), "jovi-gcs-"));
  file = join(dir, "a.txt");
  writeFileSync(file, "hello");
});
afterEach(async () => {
  await gcs.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("backup storage client", () => {
  it("Given a file, when it is stored, then the call creates only (never overwrites) and the answer's MD5 must equal the file's", async () => {
    await open().put("daily/a", file);
    await open().put("files/b", Buffer.from("bytes"));

    assert.equal(gcs.objects.get("daily/a").toString(), "hello");
    assert.equal(gcs.objects.get("files/b").toString(), "bytes");
    for (const call of gcs.calls) assert.equal(call.query.ifGenerationMatch, "0");
  });

  it("Given Google answers another MD5, an error or that the object exists, when a file is stored, then it fails and names only the status", async () => {
    gcs.next.push({ md5Hash: "wrong" });
    await assert.rejects(open().put("a", file), /^Error: storage put: what was stored differs$/);
    await assert.rejects(open().put("a", file), /^Error: storage put: the name is taken$/);
    gcs.next.push({ status: 403 });
    await assert.rejects(open().put("c", file), /^Error: storage put: status 403$/);
    gcs.next.push({ status: 503 }, { status: 503 }, { status: 503 });
    await assert.rejects(open().put("d", file), /^Error: storage put: status 503$/);
  });

  it("Given a busy answer, when a file is stored, then it is tried again", async () => {
    gcs.next.push({ status: 503 });

    await open().put("e", file);

    assert.equal(gcs.objects.get("e").toString(), "hello");
  });

  it("Given a try that stored the file but lost its answer, when it is tried again, then the stored one counts only with our MD5", async () => {
    gcs.objects.set("same", Buffer.from("hello"));
    gcs.objects.set("other", Buffer.from("not ours"));
    gcs.next.push({ status: 503 });
    await open().put("same", file);
    gcs.next.push({ status: 503 });
    await assert.rejects(open().put("other", file), /what was stored differs/);
  });

  it("Given more names than one page, when a prefix is listed, then every page is read", async () => {
    for (const name of ["x/1", "x/2", "x/3", "x/4", "x/5", "y/1"])
      gcs.objects.set(name, Buffer.from(""));

    assert.deepEqual(await open().list("x/"), ["x/1", "x/2", "x/3", "x/4", "x/5"]);
  });

  it("Given a storage class, when a file is stored, then the object gets that class", async () => {
    await open().put("files/a", file, { storageClass: "COLDLINE" });
    await open().put("daily/a", file);

    assert.equal(gcs.about.get("files/a").storageClass, "COLDLINE");
    assert.equal(gcs.calls.at(-1).query.storageClass, undefined);
  });

  it("Given a mark, when an object is marked, then only its custom time changes and the list shows it", async () => {
    await open().put("files/a b@1", file);
    await open().put("files/c@1", file);

    await open().mark("files/a b@1", new Date("2026-12-22T04:37:00Z"));

    assert.deepEqual(await open().entries("files/"), [
      { name: "files/a b@1", customTime: "2026-12-22T04:37:00.000Z" },
      { name: "files/c@1", customTime: undefined },
    ]);
    assert.equal(gcs.objects.get("files/a b@1").toString(), "hello");
  });
});
