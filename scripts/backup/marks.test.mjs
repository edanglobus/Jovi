// Spec: agent-os/specs/2026-12-22-1230-backup-costs
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fakeGcs } from "./fake-gcs.mjs";
import { createBucket } from "./gcs.mjs";
import { markCopies } from "./marks.mjs";

const now = new Date("2026-12-22T07:07:00Z");
const [one, two, three] = [1, 2, 3].map((id) => `files/job-media/biz/${id}@1`);
let gcs;
let out;
const run = () => {
  const bucket = createBucket({
    bucket: "b",
    endpoint: gcs.endpoint,
    token: async () => "t",
    waitMs: 1,
  });
  return markCopies({ bucket, now, log: (line) => out.push(line) });
};
const list = (stamp, names) =>
  gcs.objects.set(`marks/${stamp}.json`, Buffer.from(JSON.stringify(names)));

beforeEach(async () => {
  gcs = await fakeGcs();
  out = [];
  for (const name of [one, two, three]) gcs.objects.set(name, Buffer.from("x"));
});
afterEach(() => gcs.close());

describe("marks on photo copies", () => {
  it("Given today's list, when the marks job runs, then only the copies on the newest list get the time of the run", async () => {
    list("20261221T043700Z", [three]);
    list("20261222T043700Z", [one, two]);

    await run();

    assert.equal(gcs.about.get(one).customTime, now.toISOString());
    assert.equal(gcs.about.get(two).customTime, now.toISOString());
    assert.equal(gcs.about.get(three), undefined);
    assert.match(out[0], /2 marked, 0 failed/);
  });

  it("Given only yesterday's list, when the marks job runs, then nothing is marked and it fails", async () => {
    list("20261221T043700Z", [one]);

    await assert.rejects(run(), /hours old \(limit 20\)/);
    assert.equal(gcs.about.size, 0);
  });

  it("Given a list with a time in the future, when the marks job runs, then it does not count", async () => {
    list("20261222T043700Z", [one]);
    list("20270101T000000Z", []);

    await run();

    assert.equal(gcs.about.get(one).customTime, now.toISOString());
  });

  it("Given a mark that fails, when the marks job runs, then the others are marked, it fails, and the log has counts only", async () => {
    list("20261222T043700Z", [`${one}-missing`, two]);

    const error = await run().catch((thrown) => thrown);

    assert.match(error.message, /^1 copies were not marked$/);
    assert.equal(gcs.about.get(two).customTime, now.toISOString());
    assert.doesNotMatch(out.join("\n"), /biz/);
  });
});
