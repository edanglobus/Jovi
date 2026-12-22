// Spec: agent-os/specs/2026-12-22-1935-off-site-backups, agent-os/specs/2026-12-22-1230-backup-costs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { copyFiles } from "./files.mjs";

const now = new Date("2026-12-22T04:37:00Z");
const file = (path, changed = 1) => ({ bucket: "job-media", path, changed, type: "image/png" });

/** A bucket and Storage in memory; `run` answers the error, if any, and the log. */
function setup({ files, have = [], broken = [], marked = {}, manyGone }) {
  const stored = new Map(have.map((name) => [name, "old"]));
  const out = [];
  const state = { files };
  const run = () =>
    copyFiles({
      now,
      manyGone,
      list: async () => state.files,
      read: async ({ path }) => {
        if (state.onRead) state.onRead(path);
        return broken.includes(path) ? undefined : Buffer.from(path);
      },
      bucket: {
        entries: async (prefix) =>
          [...stored.keys()]
            .filter((name) => name.startsWith(prefix))
            .map((name) => ({ name, customTime: marked[name] })),
        put: async (name, body, { storageClass } = {}) => {
          assert.equal(storageClass, name.startsWith("files/") ? "COLDLINE" : undefined);
          stored.set(name, body.toString());
        },
      },
      log: (line) => out.push(line),
    }).then(
      () => undefined,
      (error) => error,
    );
  /** The list for the marks job, or undefined when none was left. */
  const toMark = () => {
    const list = stored.get("marks/20261222T043700Z.json");
    return list && JSON.parse(list);
  };
  return { stored, toMark, out, state, run };
}

describe("nightly file copy", () => {
  it("Given files in Storage, when the nightly copy runs, then only versions without a copy are copied, in any month", async () => {
    const kept = "files/job-media/biz/1@1";
    const { stored, toMark, run, out } = setup({
      files: [file("biz/1"), file("biz/2"), file("biz/3", 5)],
      have: [kept],
    });

    assert.equal(await run(), undefined);

    assert.equal(stored.get(kept), "old");
    assert.equal(stored.get("files/job-media/biz/2@1"), "biz/2");
    assert.equal(stored.get("files/job-media/biz/3@5"), "biz/3");
    assert.deepEqual(toMark(), []);
    assert.match(out[0], /3 in Storage, 2 copied, 1 already there/);
  });

  it("Given a copy whose file is gone, when the nightly copy runs, then it is on the list to mark, once", async () => {
    const { stored, toMark, run, out } = setup({
      files: [file("biz/1", 2)],
      have: ["files/job-media/biz/1@1", "files/job-media/biz/9@1", "files/job-media/biz/8@1"],
      marked: { "files/job-media/biz/8@1": "2026-12-01T07:07:00.000Z" },
    });

    assert.equal(await run(), undefined);

    assert.deepEqual(toMark(), ["files/job-media/biz/1@1", "files/job-media/biz/9@1"]);
    assert.ok(stored.has("files/job-media/biz/1@1"));
    assert.match(out[0], /2 copies without a file/);
  });

  it("Given a marked copy whose file is there again, when the nightly copy runs, then it is on the list again", async () => {
    const name = "files/job-media/biz/1@1";
    const { toMark, run } = setup({
      files: [file("biz/1")],
      have: [name],
      marked: { [name]: "2026-12-01T07:07:00.000Z" },
    });

    assert.equal(await run(), undefined);

    assert.deepEqual(toMark(), [name]);
  });

  it("Given 20 or more files gone in one night and at least half of all, or simply all, when the nightly copy runs, then it leaves no list and fails, unless a person allowed it", async () => {
    const have = Array.from({ length: 40 }, (_, i) => `files/job-media/biz/${i}@1`);
    const left = (count) => Array.from({ length: count }, (_, i) => file(`biz/${i}`));
    const half = setup({ files: left(20), have });
    const fewer = setup({ files: left(21), have });
    const allowed = setup({ files: [], have, manyGone: true });

    assert.match((await half.run()).message, /^20 of 40 files are gone, none marked$/);
    assert.equal(half.toMark(), undefined);
    const all = setup({ files: [], have: have.slice(39) });
    assert.match((await all.run()).message, /^1 of 1 files are gone, none marked$/);
    assert.equal(await fewer.run(), undefined);
    assert.equal(fewer.toMark().length, 19);
    assert.equal(await allowed.run(), undefined);
    assert.equal(allowed.toMark().length, 40);
  });

  it("Given `exports` and `imports`, when files are listed, then they are left out (made to expire)", () => {
    const code = readFileSync(new URL("./files.mjs", import.meta.url), "utf8");

    assert.match(code, /bucket_id not in \('exports', 'imports'\)/);
  });

  it("Given one file that can't be read, when the copy runs, then the others are copied, the run fails, and the log has counts only", async () => {
    const { stored, run, out } = setup({
      files: [file("biz/1"), file("biz/2"), file("biz/3")],
      broken: ["biz/2"],
    });

    const error = await run();

    assert.match(error.message, /^1 files were not copied$/);
    assert.equal([...stored.keys()].filter((name) => name.startsWith("files/")).length, 2);
    assert.match(out[0], /2 copied.*1 failed/);
    assert.doesNotMatch(out.join("\n") + error.message, /biz/);
  });

  it("Given a file deleted while the copy runs, when it can't be read, then it is skipped and the run passes", async () => {
    const { run, state, out } = setup({ files: [file("biz/1"), file("biz/2")], broken: ["biz/2"] });
    state.onRead = () => {
      state.files = [file("biz/1")];
    };

    assert.equal(await run(), undefined);
    assert.match(out[0], /1 gone meanwhile, 0 failed/);
  });
});
