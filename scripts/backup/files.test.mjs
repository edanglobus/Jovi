// Spec: agent-os/specs/2026-12-22-1935-off-site-backups
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { copyFiles } from "./files.mjs";

const now = new Date("2026-12-22T04:37:00Z");
const file = (path, changed = 1) => ({ bucket: "job-media", path, changed, type: "image/png" });

/** A bucket and Storage in memory; `run` answers the error, if any, and the log. */
function setup({ files, have = [], broken = [] }) {
  const stored = new Map(have.map((name) => [name, "old"]));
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
        list: async (prefix) => [...stored.keys()].filter((name) => name.startsWith(prefix)),
        put: async (name, body) => stored.set(name, body.toString()),
      },
      log: (line) => out.push(line),
    }).then(
      () => undefined,
      (error) => error,
    );
  return { stored, out, state, run };
}

describe("nightly file copy", () => {
  it("Given files in Storage, when the nightly copy runs, then only the ones not yet in this month's folder are copied", async () => {
    const kept = "files/2026-12/job-media/biz/1@1";
    const { stored, run, out } = setup({
      files: [file("biz/1"), file("biz/2"), file("biz/3", 5)],
      have: [kept, "files/2026-11/job-media/biz/2@1", "files/2026-12/job-media/biz/3@1"],
    });

    assert.equal(await run(), undefined);

    assert.equal(stored.get(kept), "old");
    assert.equal(stored.get("files/2026-12/job-media/biz/2@1"), "biz/2");
    assert.equal(stored.get("files/2026-12/job-media/biz/3@5"), "biz/3");
    assert.match(out[0], /3 in Storage, 2 copied, 1 already there/);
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
