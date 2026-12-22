// Spec: agent-os/specs/2026-12-22-1935-off-site-backups, agent-os/specs/2026-12-22-1230-backup-costs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { copyFiles } from "./files.mjs";

const now = new Date("2026-12-22T04:37:00Z");
const file = (path, changed = 1) => ({ bucket: "job-media", path, changed, type: "image/png" });

/** A bucket and Storage in memory; `run` answers the error, if any, and the log. */
function setup({ files, have = [], broken = [], marked = {}, unmarkable = [] }) {
  const stored = new Map(have.map((name) => [name, "old"]));
  const marks = new Map(Object.entries(marked));
  const out = [];
  const state = { files };
  const run = () =>
    copyFiles({
      now,
      list: async () => state.files,
      read: async ({ path }) => {
        if (state.onRead) state.onRead(path);
        return broken.includes(path) ? undefined : Buffer.from(path);
      },
      bucket: {
        entries: async (prefix) =>
          [...stored.keys()]
            .filter((name) => name.startsWith(prefix))
            .map((name) => ({ name, customTime: marks.get(name) })),
        put: async (name, body, { storageClass }) => {
          assert.equal(storageClass, "COLDLINE");
          stored.set(name, body.toString());
        },
        mark: async (name, at) => {
          if (unmarkable.includes(name)) throw new Error("storage mark: status 403");
          marks.set(name, at.toISOString());
        },
      },
      log: (line) => out.push(line),
    }).then(
      () => undefined,
      (error) => error,
    );
  return { stored, marks, out, state, run };
}

describe("nightly file copy", () => {
  it("Given files in Storage, when the nightly copy runs, then only versions without a copy are copied, in any month", async () => {
    const kept = "files/job-media/biz/1@1";
    const { stored, marks, run, out } = setup({
      files: [file("biz/1"), file("biz/2"), file("biz/3", 5)],
      have: [kept],
    });

    assert.equal(await run(), undefined);

    assert.equal(stored.get(kept), "old");
    assert.equal(stored.get("files/job-media/biz/2@1"), "biz/2");
    assert.equal(stored.get("files/job-media/biz/3@5"), "biz/3");
    assert.equal(marks.size, 0);
    assert.match(out[0], /3 in Storage, 2 copied, 1 already there/);
  });

  it("Given a copy whose file is gone, when the nightly copy runs, then it is marked once with the time of the run", async () => {
    const before = "2026-12-01T04:37:00.000Z";
    const { stored, marks, run, out } = setup({
      files: [file("biz/1", 2)],
      have: ["files/job-media/biz/1@1", "files/job-media/biz/9@1", "files/job-media/biz/8@1"],
      marked: { "files/job-media/biz/8@1": before },
    });

    assert.equal(await run(), undefined);

    assert.deepEqual(Object.fromEntries(marks), {
      "files/job-media/biz/1@1": now.toISOString(),
      "files/job-media/biz/9@1": now.toISOString(),
      "files/job-media/biz/8@1": before,
    });
    assert.equal(stored.size, 4);
    assert.match(out[0], /2 marked as gone/);
  });

  it("Given a marked copy whose file is there again, when the nightly copy runs, then its mark is renewed", async () => {
    const name = "files/job-media/biz/1@1";
    const { marks, run } = setup({
      files: [file("biz/1")],
      have: [name],
      marked: { [name]: "2026-12-01T04:37:00.000Z" },
    });

    assert.equal(await run(), undefined);

    assert.equal(marks.get(name), now.toISOString());
  });

  it("Given an empty file list and many copies, when the nightly copy runs, then nothing is marked and the run fails", async () => {
    const have = Array.from({ length: 100 }, (_, i) => `files/job-media/biz/${i}@1`);
    const many = setup({ files: [], have });
    const few = setup({ files: [], have: have.slice(1) });

    assert.match((await many.run()).message, /^the file list is empty but 100 copies exist$/);
    assert.equal(many.marks.size, 0);
    assert.equal(await few.run(), undefined);
    assert.equal(few.marks.size, 99);
  });

  it("Given a mark that fails, when the nightly copy runs, then the others are marked and the run fails", async () => {
    const { marks, run, out } = setup({
      files: [file("biz/3")],
      have: ["files/job-media/biz/1@1", "files/job-media/biz/2@1"],
      unmarkable: ["files/job-media/biz/1@1"],
    });

    const error = await run();

    assert.match(error.message, /^1 copies were not marked$/);
    assert.equal(marks.size, 1);
    assert.doesNotMatch(out.join("\n") + error.message, /biz/);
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
    assert.equal(stored.size, 2);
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
