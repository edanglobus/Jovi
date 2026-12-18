// Spec: agent-os/specs/2026-12-18-2311-storage-nightly-cleanup (B174, acceptance "Nightly queue
// items" and "Handler"). The files.clean_storage kind and item on a real Postgres as jovi_api,
// with the fake Storage.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeFileStorage } from "../../../../integrations/storage";
import { createLogger } from "../../../../platform/logger";
import { enqueue } from "../../../../platform/queue";
import { startTestDb, type TestDb } from "../../../../platform/testing";
import { cleanStorageKind, createStorageCleanup } from "../../index";

let testDb: TestDb;
let ownerId: string;
let businessId: string;
let jobId: string;

const silent = createLogger("fatal", {}, () => undefined);

beforeAll(async () => {
  testDb = await startTestDb();
  ownerId = await testDb.signUp("+15125558174");
  const { bearer } = await testDb.tokenFor(ownerId);
  businessId = randomUUID();
  const created = await testDb.app().request("/v1/businesses", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify({
      id: businessId,
      name: "Lone Star Locks",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
  });
  expect(created.status, await created.clone().text()).toBe(201);
  const customerId = randomUUID();
  jobId = randomUUID();
  await testDb.admin`
    insert into customers.customers (id, business_id, phone, name, last_address, job_count)
    values (${customerId}, ${businessId}, '+15125559174', 'Carla', '1 Main St', 1)`;
  await testDb.admin`
    insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
    select ${jobId}, ${businessId}, ${customerId}, id, '1 Main St', ${ownerId}
      from jobs.job_types where business_id = ${businessId} order by sort limit 1`;
}, 120_000);

afterAll(async () => {
  await testDb?.stop();
});

/** A ready photo of the job, deleted `days` ago, with its file in Storage. */
async function deletedPhoto(days: number) {
  const id = randomUUID();
  const path = `${businessId}/${jobId}/${id}`;
  await testDb.admin`
    insert into files.attachments (id, business_id, job_id, kind, bucket, storage_path, mime_type,
                                   size_bytes, sha256, uploaded_by, state, finished_at, created_at,
                                   deleted_at)
    values (${id}, ${businessId}, ${jobId}, 'photo', 'job-media', ${path}, 'image/jpeg', 4000,
            ${"a".repeat(64)}, ${ownerId}, 'ready', now() - interval '60 days',
            now() - interval '60 days', now() - make_interval(days => ${days}))`;
  await testDb.admin`
    insert into storage.objects (bucket_id, name, created_at)
    values ('job-media', ${path}, now() - interval '60 days')`;
  return { id, path };
}

const item = () => ({
  id: randomUUID(),
  businessId,
  kind: "files.clean_storage",
  payload: {},
  tries: 1,
});

describe("files.clean_storage kind", () => {
  it("given no `platform.queue_kinds` row for `files.clean_storage`, when an owner enqueues it through the API, then it is refused with forbidden", async () => {
    const db = testDb.openDb(1);

    const call = db.asCaller(ownerId, (query) =>
      enqueue(query, cleanStorageKind, { businessId, payload: {} }),
    );

    await expect(call).rejects.toMatchObject({ kind: "forbidden" });
    expect(cleanStorageKind.name).toBe("files.clean_storage");
  });
});

describe("files.clean_storage item on Postgres", () => {
  it("given a stale deleted attachment, when the item runs and `remove` succeeds, then its `file_removed_at` is set and an audit row is written", async () => {
    const photo = await deletedPhoto(31);
    const storage = createFakeFileStorage();
    const cleanup = createStorageCleanup({
      db: testDb.openDb(1),
      remover: storage,
      logger: silent,
    });

    await cleanup.run(item(), { signal: new AbortController().signal });

    expect(storage.calls).toContainEqual({
      op: "remove",
      bucket: "job-media",
      paths: [photo.path],
    });
    const [row] = await testDb.admin<{ removed: boolean }[]>`
      select file_removed_at is not null as removed from files.attachments where id = ${photo.id}`;
    expect(row?.removed).toBe(true);
    const audit = await testDb.admin<{ changed: string[] }[]>`
      select changed_columns as changed from audit.log
       where table_name = 'files.attachments' and action = 'files.attachments.update'
         and row_id = ${photo.id}
         and 'file_removed_at' = any (changed_columns)`;
    expect(audit).toHaveLength(1);
  });
});
