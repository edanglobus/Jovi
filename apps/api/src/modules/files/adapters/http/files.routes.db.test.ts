// Spec: agent-os/specs/2026-12-15-1030-storage-base, 2026-12-15-1600-upload-limits (B202),
// 2026-12-21-0631-close-photo-view (B314: the close photo of a done job) and
// 2026-12-21-0730-business-logo (B148: the business logo and its link).
// The buckets, and the files routes on a real Postgres with the fake Storage: rows, live rights
// (jobs.file_access), what Storage saved, the pending cap.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { type ApiError, storageBuckets } from "@jovi/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as storageIntegration from "../../../../integrations/storage";
import {
  createFakeFileStorage,
  createFakeLogoReader,
  createSupabaseFileStorage,
  type LogoReader,
} from "../../../../integrations/storage";
import { loadConfig } from "../../../../platform/config";
import type { LogFields, Logger } from "../../../../platform/logger";
import { startTestDb, type TestDb } from "../../../../platform/testing";
import { makeReceiptToken, makeUnsubscribeToken } from "../../../messaging";
import { makeLogoToken } from "../../index";

const migration = join(
  resolve(__dirname, "../../../../../../.."),
  "supabase/migrations/20261215103200_files_attachments.sql",
);

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512557${String(1000 + phoneCount++).padStart(4, "0")}`;
const MB = 1024 * 1024;

type App = ReturnType<TestDb["app"]>;

const send = (app: App, bearer: string, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: {
      authorization: `Bearer ${bearer}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const codeOf = async (response: Response) =>
  ((await response.clone().json()) as ApiError).error.code;

interface Person {
  userId: string;
  bearer: string;
}

async function person(): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  return { userId, bearer: (await db.tokenFor(userId)).bearer };
}

/**
 * A business with owner Olive and techs Ann and Al, all on one app with its own fake Storage.
 * Tokens are taken after joining, so each holds the business.
 */
async function shop() {
  const storage = createFakeFileStorage();
  const app = db.app({ storage });
  const owner = await person();
  const businessId = randomUUID();
  const created = await send(app, owner.bearer, "POST", "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status, await created.clone().text()).toBe(201);
  const olive: Person = { ...owner, bearer: (await db.tokenFor(owner.userId)).bearer };

  const join = async (name: string): Promise<Person> => {
    const tech = await person();
    const [row] = await db.admin`select phone from auth.users where id = ${tech.userId}`;
    const invite = await send(app, olive.bearer, "POST", "/v1/invites", {
      businessId,
      phone: `+${row?.phone}`,
      name,
    });
    expect(invite.status, await invite.clone().text()).toBe(201);
    const { token } = (await invite.json()) as { token: string };
    const joined = await send(app, tech.bearer, "POST", "/v1/invites/join", { token });
    expect(joined.status, await joined.clone().text()).toBe(200);
    return { ...tech, bearer: (await db.tokenFor(tech.userId)).bearer };
  };
  const ann = await join("Ann");
  const al = await join("Al");
  return { app, storage, businessId, olive, ann, al };
}

type Shop = Awaited<ReturnType<typeof shop>>;

/** A new job of the shop; given to `tech` (accepted) when one is named. */
async function job(s: Shop, tech?: Person) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  const created = await send(s.app, s.olive.bearer, "POST", "/v1/jobs", {
    id: jobId,
    businessId: s.businessId,
    phone: nextPhone(),
    customerName: "Carla",
    address: "1 Main St, Austin",
    jobTypeId: type?.id,
    urgent: true,
    customFields,
  });
  expect(created.status, await created.clone().text()).toBe(201);
  if (tech) {
    const assigned = await send(s.app, s.olive.bearer, "POST", `/v1/jobs/${jobId}/assign`, {
      businessId: s.businessId,
      techId: tech.userId,
      allowOverlap: true,
    });
    expect(assigned.status, await assigned.clone().text()).toBe(200);
  }
  return jobId;
}

const photo = (s: Shop, jobId: string, overrides: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  businessId: s.businessId,
  jobId,
  kind: "photo",
  mimeType: "image/jpeg",
  sizeBytes: 400_000,
  sha256: "a".repeat(64),
  ...overrides,
});

const start = (s: Shop, who: Person, body: Record<string, unknown>) =>
  send(s.app, who.bearer, "POST", "/v1/attachments", body);
const finish = (s: Shop, who: Person, id: string, businessId = s.businessId) =>
  send(s.app, who.bearer, "POST", `/v1/attachments/${id}/finish`, { businessId });
const link = (s: Shop, who: Person, id: string, businessId = s.businessId) =>
  send(s.app, who.bearer, "GET", `/v1/attachments/${id}/link?businessId=${businessId}`);
const list = (s: Shop, who: Person, jobId: string, query = "", businessId = s.businessId) =>
  send(s.app, who.bearer, "GET", `/v1/jobs/${jobId}/attachments?businessId=${businessId}${query}`);

/** What Storage would keep after the phone's PUT (Supabase writes the size and type). */
async function putInStorage(bucket: string, path: string, size = 390_000, mimetype = "image/jpeg") {
  await db.admin`
    insert into storage.objects (bucket_id, name, owner, metadata)
    values (${bucket}, ${path}, null, ${db.admin.json({ size, mimetype })})`;
}

async function rowsOf(id: string) {
  return db.admin<
    {
      business_id: string;
      job_id: string;
      kind: string;
      bucket: string;
      storage_path: string;
      state: string;
      uploaded_by: string;
      size_bytes: number;
      mime_type: string;
      finished_at: Date | null;
    }[]
  >`
    select business_id, job_id, kind, bucket, storage_path, state, uploaded_by, size_bytes,
           mime_type, finished_at
      from files.attachments where id = ${id}`;
}

/** Starts, uploads and finishes a photo; gives its id. */
async function finishedPhoto(s: Shop, who: Person, jobId: string) {
  const body = photo(s, jobId);
  const started = await start(s, who, body);
  expect(started.status, await started.clone().text()).toBe(201);
  await putInStorage("job-media", `${s.businessId}/${jobId}/${body.id}`);
  const finished = await finish(s, who, body.id);
  expect(finished.status, await finished.clone().text()).toBe(200);
  return body.id;
}

/** Moves a given job as the database owner, along the legal order. */
async function moveJob(jobId: string, to: "done" | "canceled") {
  const steps = to === "done" ? ["on_the_way", "arrived", "done"] : ["canceled"];
  for (const status of steps)
    await db.admin`update jobs.jobs set status = ${status} where id = ${jobId}`;
}

describe("start an upload", () => {
  it("Given a tech on their own accepted job, when they start a photo, then a pending attachment is saved at business_id/job_id/attachment_id in job-media and the answer is 201 with a Storage PUT link", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const body = photo(s, jobId);

    const response = await start(s, s.ann, body);

    expect(response.status, await response.clone().text()).toBe(201);
    const path = `${s.businessId}/${jobId}/${body.id}`;
    const answer = (await response.json()) as {
      attachmentId: string;
      upload: { url: string; method: string; expiresAt: string };
    };
    expect(answer.attachmentId).toBe(body.id);
    expect(answer.upload.method).toBe("PUT");
    expect(new URL(answer.upload.url).pathname).toContain(`/job-media/${path}`);
    expect(await rowsOf(body.id)).toEqual([
      expect.objectContaining({
        business_id: s.businessId,
        job_id: jobId,
        kind: "photo",
        bucket: "job-media",
        storage_path: path,
        state: "pending",
        uploaded_by: s.ann.userId,
        finished_at: null,
      }),
    ]);
    expect(s.storage.calls).toEqual([
      expect.objectContaining({ op: "signUpload", bucket: "job-media", path }),
    ]);
  });

  it("Given an owner and any job of their business, when they start a receipt, then it is saved in receipts and the answer is 201 with a Storage PUT link", async () => {
    const s = await shop();
    const jobId = await job(s);
    const body = photo(s, jobId, {
      kind: "receipt",
      mimeType: "application/pdf",
      sizeBytes: 8 * MB,
    });

    const response = await start(s, s.olive, body);

    expect(response.status, await response.clone().text()).toBe(201);
    const path = `${s.businessId}/${jobId}/${body.id}`;
    const answer = (await response.json()) as { upload: { url: string; method: string } };
    expect(answer.upload.method).toBe("PUT");
    expect(new URL(answer.upload.url).pathname).toContain(`/receipts/${path}`);
    expect(await rowsOf(body.id)).toEqual([
      expect.objectContaining({
        bucket: "receipts",
        kind: "receipt",
        storage_path: path,
        state: "pending",
        uploaded_by: s.olive.userId,
      }),
    ]);
  });

  it("Given a pending attachment, when the same person starts the same id again, then no second row is made and a fresh link is answered", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const body = photo(s, jobId);
    await start(s, s.ann, body);

    const again = await start(s, s.ann, body);

    expect(again.status, await again.clone().text()).toBe(201);
    expect(((await again.json()) as { attachmentId: string }).attachmentId).toBe(body.id);
    expect(await rowsOf(body.id)).toHaveLength(1);
    expect(s.storage.calls.filter((call) => call.op === "signUpload")).toHaveLength(2);
  });

  it("Given an attachment id used for another job, kind or person, when it is started, then the answer is 409 attachment_id_taken", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const otherJobId = await job(s, s.ann);
    const body = photo(s, jobId);
    await start(s, s.ann, body);

    const otherJob = await start(s, s.ann, { ...body, jobId: otherJobId });
    const otherKind = await start(s, s.ann, { ...body, kind: "receipt" });
    const otherPerson = await start(s, s.olive, body);

    for (const response of [otherJob, otherKind, otherPerson]) {
      expect(response.status, await response.clone().text()).toBe(409);
      expect(await codeOf(response)).toBe("attachment_id_taken");
    }
    expect(await rowsOf(body.id)).toEqual([
      expect.objectContaining({ job_id: jobId, kind: "photo", uploaded_by: s.ann.userId }),
    ]);
  });

  it("Given a finished attachment, when its id is started again, then the answer is 409 attachment_id_taken", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const id = await finishedPhoto(s, s.ann, jobId);

    const again = await start(s, s.ann, photo(s, jobId, { id }));

    expect(again.status, await again.clone().text()).toBe(409);
    expect(await codeOf(again)).toBe("attachment_id_taken");
    expect((await rowsOf(id))[0]?.state).toBe("ready");
  });

  it("Given Storage can't be reached, when a start is sent, then the answer is 503 storage_unavailable and the same id can be started again", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const body = photo(s, jobId);
    s.storage.fail = "unavailable";

    const down = await start(s, s.ann, body);
    s.storage.fail = undefined;
    const again = await start(s, s.ann, body);

    expect(down.status, await down.clone().text()).toBe(503);
    expect(await codeOf(down)).toBe("storage_unavailable");
    expect(again.status, await again.clone().text()).toBe(201);
    expect(await rowsOf(body.id)).toHaveLength(1);
  });
});

describe("finish an upload", () => {
  it("Given a pending attachment whose file is in Storage, when the uploader finishes it, then it is ready with the size and type Storage saved", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const body = photo(s, jobId, { sizeBytes: 400_000, mimeType: "image/jpeg" });
    await start(s, s.ann, body);
    await putInStorage("job-media", `${s.businessId}/${jobId}/${body.id}`, 380_123, "image/png");

    const response = await finish(s, s.ann, body.id);

    expect(response.status, await response.clone().text()).toBe(200);
    const { attachment } = (await response.json()) as { attachment: Record<string, unknown> };
    expect(attachment).toMatchObject({
      id: body.id,
      businessId: s.businessId,
      jobId,
      kind: "photo",
      mimeType: "image/png",
      sizeBytes: 380_123,
      sha256: body.sha256,
      uploadedBy: s.ann.userId,
    });
    expect(await rowsOf(body.id)).toEqual([
      expect.objectContaining({
        state: "ready",
        size_bytes: 380_123,
        mime_type: "image/png",
        finished_at: expect.any(Date),
      }),
    ]);
  });

  it("Given a finished attachment, when it is finished again, then the answer is the same attachment", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const body = photo(s, jobId);
    await start(s, s.ann, body);
    await putInStorage("job-media", `${s.businessId}/${jobId}/${body.id}`);
    const first = await finish(s, s.ann, body.id);

    const second = await finish(s, s.ann, body.id);

    expect(first.status, await first.clone().text()).toBe(200);
    expect(second.status, await second.clone().text()).toBe(200);
    expect(await second.json()).toEqual(await first.json());
  });

  it("Given a pending attachment with no file in Storage, when it is finished, then the answer is 409 file_missing", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const body = photo(s, jobId);
    await start(s, s.ann, body);

    const response = await finish(s, s.ann, body.id);

    expect(response.status, await response.clone().text()).toBe(409);
    expect(await codeOf(response)).toBe("file_missing");
    expect((await rowsOf(body.id))[0]?.state).toBe("pending");
  });

  it("Given someone else's pending attachment, when a person finishes it, then the answer is 404", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const body = photo(s, jobId);
    await start(s, s.ann, body);
    await putInStorage("job-media", `${s.businessId}/${jobId}/${body.id}`);

    const byOwner = await finish(s, s.olive, body.id);
    const byOtherTech = await finish(s, s.al, body.id);

    for (const response of [byOwner, byOtherTech]) {
      expect(response.status, await response.clone().text()).toBe(404);
      expect(await codeOf(response)).toBe("not_found");
    }
    expect((await rowsOf(body.id))[0]?.state).toBe("pending");
  });
});

describe("read", () => {
  it("Given a finished photo on a job the owner sees, when the owner asks for its link, then a signed read link that ends in 300 seconds is answered", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const id = await finishedPhoto(s, s.ann, jobId);
    const before = Date.now();

    const response = await link(s, s.olive, id);

    expect(response.status, await response.clone().text()).toBe(200);
    const answer = (await response.json()) as { url: string; expiresAt: string };
    const path = `${s.businessId}/${jobId}/${id}`;
    expect(new URL(answer.url).pathname).toContain(`/job-media/${path}`);
    const lasts = new Date(answer.expiresAt).getTime() - before;
    expect(lasts).toBeGreaterThan(295_000);
    expect(lasts).toBeLessThanOrEqual(305_000);
    expect(s.storage.calls.at(-1)).toEqual(
      expect.objectContaining({ op: "signRead", bucket: "job-media", path, seconds: 300 }),
    );
  });

  it("Given a finished photo on the tech's own active job, when the tech asks for its link, then a signed read link is answered", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const id = await finishedPhoto(s, s.ann, jobId);

    const response = await link(s, s.ann, id);

    expect(response.status, await response.clone().text()).toBe(200);
    const answer = (await response.json()) as { url: string };
    expect(new URL(answer.url).pathname).toContain(`/job-media/${s.businessId}/${jobId}/${id}`);
  });

  it("Given a pending or deleted attachment, when anyone asks for its link, then the answer is 404", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const pending = photo(s, jobId);
    await start(s, s.ann, pending);
    const deleted = await finishedPhoto(s, s.ann, jobId);
    await db.admin`update files.attachments set deleted_at = now() where id = ${deleted}`;
    const signsBefore = s.storage.calls.length;

    const answers = [
      await link(s, s.olive, pending.id),
      await link(s, s.ann, pending.id),
      await link(s, s.olive, deleted),
      await link(s, s.ann, deleted),
    ];

    for (const response of answers) {
      expect(response.status, await response.clone().text()).toBe(404);
      expect(await codeOf(response)).toBe("not_found");
    }
    expect(s.storage.calls).toHaveLength(signsBefore);
  });

  it("Given a job with finished, pending and deleted files, when its files are listed, then only the finished ones come, oldest first, paged with a cursor", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const first = await finishedPhoto(s, s.ann, jobId);
    await start(s, s.ann, photo(s, jobId));
    const second = await finishedPhoto(s, s.ann, jobId);
    const deleted = await finishedPhoto(s, s.ann, jobId);
    await db.admin`update files.attachments set deleted_at = now() where id = ${deleted}`;

    const pageOne = await list(s, s.olive, jobId, "&limit=1");
    const { items: itemsOne, nextCursor } = (await pageOne.clone().json()) as {
      items: { id: string }[];
      nextCursor: string | null;
    };
    const pageTwo = await list(
      s,
      s.olive,
      jobId,
      `&limit=1&cursor=${encodeURIComponent(nextCursor ?? "")}`,
    );

    expect(pageOne.status, await pageOne.clone().text()).toBe(200);
    expect(itemsOne.map((item) => item.id)).toEqual([first]);
    expect(nextCursor).toEqual(expect.any(String));
    expect(pageTwo.status, await pageTwo.clone().text()).toBe(200);
    const two = (await pageTwo.json()) as { items: { id: string }[]; nextCursor: string | null };
    expect(two.items.map((item) => item.id)).toEqual([second]);
    expect(two.nextCursor).toBeNull();
    const all = (await (await list(s, s.ann, jobId)).json()) as { items: { id: string }[] };
    expect(all.items.map((item) => item.id)).toEqual([first, second]);
  });
});

describe("files permissions", () => {
  it("Given a tech, when they start, finish, list or link files of another tech's job, then they get 404", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const finished = await finishedPhoto(s, s.ann, jobId);
    const pending = photo(s, jobId);
    await start(s, s.ann, pending);
    await putInStorage("job-media", `${s.businessId}/${jobId}/${pending.id}`);
    const signsBefore = s.storage.calls.length;

    const answers = [
      await start(s, s.al, photo(s, jobId)),
      await finish(s, s.al, pending.id),
      await list(s, s.al, jobId),
      await link(s, s.al, finished),
    ];

    for (const response of answers) {
      expect(response.status, await response.clone().text()).toBe(404);
      expect(await codeOf(response)).toBe("not_found");
    }
    expect(s.storage.calls).toHaveLength(signsBefore);
    expect((await rowsOf(pending.id))[0]?.state).toBe("pending");
  });

  it("Given a tech, when their job is no longer active (done or canceled), then starting, listing and links answer 404", async () => {
    const s = await shop();
    const doneJob = await job(s, s.ann);
    const canceledJob = await job(s, s.ann);
    const doneFile = await finishedPhoto(s, s.ann, doneJob);
    const canceledFile = await finishedPhoto(s, s.ann, canceledJob);
    await moveJob(doneJob, "done");
    await moveJob(canceledJob, "canceled");

    const answers = [
      await start(s, s.ann, photo(s, doneJob)),
      await start(s, s.ann, photo(s, canceledJob)),
      await list(s, s.ann, doneJob),
      await list(s, s.ann, canceledJob),
      await link(s, s.ann, doneFile),
      await link(s, s.ann, canceledFile),
    ];

    for (const response of answers) {
      expect(response.status, await response.clone().text()).toBe(404);
      expect(await codeOf(response)).toBe("not_found");
    }
  });

  it("Given a person in business A, when they use a job or attachment of business B, then they get 404", async () => {
    const a = await shop();
    const b = await shop();
    const jobOfB = await job(b, b.ann);
    const finishedOfB = await finishedPhoto(b, b.ann, jobOfB);
    const pendingOfB = photo(b, jobOfB);
    await start(b, b.ann, pendingOfB);
    await putInStorage("job-media", `${b.businessId}/${jobOfB}/${pendingOfB.id}`);
    const signsBefore = a.storage.calls.length;

    const answers = [
      // Business B named: Olive is not in it.
      await start(a, a.olive, photo(b, jobOfB)),
      await finish(a, a.olive, pendingOfB.id, b.businessId),
      await list(a, a.olive, jobOfB, "", b.businessId),
      await link(a, a.olive, finishedOfB, b.businessId),
      // Her own business named, with B's job or file.
      await start(a, a.olive, photo(a, jobOfB)),
      await finish(a, a.olive, pendingOfB.id),
      await list(a, a.olive, jobOfB),
      await link(a, a.olive, finishedOfB),
    ];

    for (const response of answers) {
      expect(response.status, await response.clone().text()).toBe(404);
      expect(await codeOf(response)).toBe("not_found");
    }
    expect(a.storage.calls).toHaveLength(signsBefore);
    expect((await rowsOf(pendingOfB.id))[0]?.state).toBe("pending");
  });

  it("Given a tech disabled after their token was issued, when they start or ask for a link, then they get 404 and Storage is never called", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const finished = await finishedPhoto(s, s.ann, jobId);
    const disabled = await send(s.app, s.olive.bearer, "POST", "/v1/members/disable", {
      businessId: s.businessId,
      userId: s.ann.userId,
    });
    expect(disabled.status, await disabled.clone().text()).toBe(200);
    const signsBefore = s.storage.calls.length;
    const body = photo(s, jobId);

    const started = await start(s, s.ann, body);
    const linked = await link(s, s.ann, finished);

    for (const response of [started, linked]) {
      expect(response.status, await response.clone().text()).toBe(404);
      expect(await codeOf(response)).toBe("not_found");
    }
    expect(s.storage.calls).toHaveLength(signsBefore);
    expect(await rowsOf(body.id)).toEqual([]);
  });
});

/** `n` pending photos of `who` on `jobId`, written straight to the table; gives their ids. */
async function pendingFiles(businessId: string, jobId: string, who: Person, n: number) {
  const rows = await db.admin<{ id: string }[]>`
    insert into files.attachments (id, business_id, job_id, kind, bucket, storage_path,
                                   mime_type, size_bytes, sha256, uploaded_by)
    select f.id, ${businessId}, ${jobId}, 'photo', 'job-media',
           ${businessId} || '/' || ${jobId} || '/' || f.id, 'image/jpeg', 4000,
           repeat('a', 64), ${who.userId}
      from (select gen_random_uuid() as id from generate_series(1, ${n}::int)) f
    returning id`;
  return rows.map((row) => row.id);
}

async function pendingOf(who: Person) {
  const [row] = await db.admin<{ n: number }[]>`
    select count(*)::int as n from files.attachments
     where uploaded_by = ${who.userId} and state = 'pending' and deleted_at is null`;
  return row?.n ?? 0;
}

describe("pending cap (B202)", () => {
  it("Given a tech with 20 pending files on their job, when they start one more, then the answer is 429 `too_many_pending_files` and the error names no file", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const pending = await pendingFiles(s.businessId, jobId, s.ann, 20);
    const body = photo(s, jobId);
    const signsBefore = s.storage.calls.length;

    const response = await start(s, s.ann, body);

    const text = await response.clone().text();
    expect(response.status, text).toBe(429);
    expect(await codeOf(response)).toBe("too_many_pending_files");
    for (const id of [body.id, ...pending]) expect(text).not.toContain(id);
    expect(text).not.toContain(`${s.businessId}/${jobId}`);
    expect(await rowsOf(body.id)).toEqual([]);
    expect(s.storage.calls).toHaveLength(signsBefore);
  });
});

describe("files permissions with the pending cap (B202)", () => {
  it("Given a tech, when they start a file on another tech's job, then they still get 404 and no pending file is counted for them", async () => {
    const s = await shop();
    const alsJob = await job(s, s.al);
    const annsJob = await job(s, s.ann);
    // Al is at the per-person cap, so a cap check before the rights check would answer 429.
    await pendingFiles(s.businessId, alsJob, s.al, 50);

    const response = await start(s, s.al, photo(s, annsJob));

    expect(response.status, await response.clone().text()).toBe(404);
    expect(await codeOf(response)).toBe("not_found");
    expect(await pendingOf(s.al)).toBe(50);
  });

  it("Given a person in business A, when they start a file on a job of business B, then they get 404", async () => {
    const a = await shop();
    const b = await shop();
    const jobOfA = await job(a, a.ann);
    const jobOfB = await job(b, b.ann);
    // Olive is at the per-person cap in A, so a cap check before the rights check would say 429.
    await pendingFiles(a.businessId, jobOfA, a.olive, 50);

    const answers = [
      await start(a, a.olive, photo(b, jobOfB)),
      await start(a, a.olive, photo(a, jobOfB)),
    ];

    for (const response of answers) {
      expect(response.status, await response.clone().text()).toBe(404);
      expect(await codeOf(response)).toBe("not_found");
    }
    expect(await pendingOf(a.olive)).toBe(50);
  });
});

// The bucket limits live twice, in the migration and in storageBuckets; this reads both.
const readBuckets = () =>
  db.admin<
    { id: string; public: boolean; file_size_limit: number; allowed_mime_types: string[] }[]
  >`
    select id, public, file_size_limit::bigint::int as file_size_limit, allowed_mime_types
      from storage.buckets
     where id in ('job-media', 'receipts', 'exports', 'imports', 'logos', 'invoices')
     order by id`;

describe("storage buckets", () => {
  it("Given the migrations ran, when the bucket limits are read, then each bucket's size limit and MIME list equal storageBuckets in the shared contract", async () => {
    const rows = await readBuckets();

    const fromDb = Object.fromEntries(
      rows.map((row) => [
        row.id,
        { maxBytes: row.file_size_limit, mimeTypes: [...row.allowed_mime_types].sort() },
      ]),
    );
    const fromContract = Object.fromEntries(
      Object.entries(storageBuckets).map(([id, limits]) => [
        id,
        { maxBytes: limits.maxBytes, mimeTypes: [...limits.mimeTypes].sort() },
      ]),
    );
    expect(fromDb).toEqual(fromContract);
  });

  it("Given the bucket migration ran once, when it runs again, then it still succeeds and the buckets are unchanged", async () => {
    const sql = readFileSync(migration, "utf8");
    // The bucket statement of the migration, as written there (ends at the first ; at a line end).
    const bucketInsert = sql.match(/insert into storage\.buckets[\s\S]*?;[ \t]*$/m)?.[0];
    const before = await readBuckets();

    await db.admin.unsafe(bucketInsert ?? "select 'no bucket insert in the migration'");

    expect(bucketInsert).toMatch(/on conflict \(id\) do update/);
    expect(await readBuckets()).toEqual(before);
  });
});

// B314: the close photo of a done job (its newest ready photo), with a fresh short link.
const closePhoto = (s: Shop, who: Person, jobId: string, businessId = s.businessId) =>
  send(s.app, who.bearer, "GET", `/v1/jobs/${jobId}/close-photo?businessId=${businessId}`);

interface ClosePhotoAnswer {
  photo: {
    attachmentId: string;
    url: string;
    expiresAt: string;
    takenAt: string;
    takenBy: string | null;
  } | null;
}

/** A done job of Ann's with one ready photo she added before the close; gives both ids. */
async function doneJobWithPhoto(s: Shop) {
  const jobId = await job(s, s.ann);
  const photoId = await finishedPhoto(s, s.ann, jobId);
  await moveJob(jobId, "done");
  return { jobId, photoId };
}

async function createdAtOf(id: string) {
  const [row] = await db.admin<{ created_at: Date }[]>`
    select created_at from files.attachments where id = ${id}`;
  return row?.created_at;
}

/** A member of the shop with its own role holding `actions` (no owner keys). */
async function officePerson(s: Shop, key: string, actions: string[]): Promise<Person> {
  const office = await person();
  await db.admin`
    insert into identity.users (id, phone, name)
    select id, '+' || phone, ${key} from auth.users where id = ${office.userId}
    on conflict (id) do nothing`;
  const roleId = randomUUID();
  await db.admin`
    insert into identity.roles (id, business_id, key, name)
    values (${roleId}, ${s.businessId}, ${key}, ${key})`;
  for (const action of actions) {
    await db.admin`
      insert into identity.role_permissions (business_id, role_id, permission_key)
      values (${s.businessId}, ${roleId}, ${action})`;
  }
  await db.admin`
    insert into identity.memberships (business_id, user_id, role_id, active)
    values (${s.businessId}, ${office.userId}, ${roleId}, true)`;
  return { ...office, bearer: (await db.tokenFor(office.userId)).bearer };
}

async function expectNotFound(responses: Response[]) {
  for (const response of responses) {
    expect(response.status, await response.clone().text()).toBe(404);
    expect(await codeOf(response)).toBe("not_found");
  }
}

describe("close photo (B314)", () => {
  it("Given a done job with a ready close photo, when the owner asks for its close photo, then the answer is 200 with the attachment id, a signed url, `expiresAt` 300 s ahead, `takenAt` and the tech's name in `takenBy`", async () => {
    const s = await shop();
    const { jobId, photoId } = await doneJobWithPhoto(s);
    const before = Date.now();

    const response = await closePhoto(s, s.olive, jobId);

    expect(response.status, await response.clone().text()).toBe(200);
    const { photo: answer } = (await response.json()) as ClosePhotoAnswer;
    const path = `${s.businessId}/${jobId}/${photoId}`;
    expect(answer?.attachmentId).toBe(photoId);
    expect(new URL(answer?.url ?? "").pathname).toContain(`/job-media/${path}`);
    const lasts = new Date(answer?.expiresAt ?? 0).getTime() - before;
    expect(lasts).toBeGreaterThan(295_000);
    expect(lasts).toBeLessThanOrEqual(305_000);
    expect(new Date(answer?.takenAt ?? 0).getTime()).toBe((await createdAtOf(photoId))?.getTime());
    expect(answer?.takenBy).toBe("Ann");
    expect(s.storage.calls.at(-1)).toEqual(
      expect.objectContaining({ op: "signRead", bucket: "job-media", path, seconds: 300 }),
    );
  });

  it("Given a done job with no photo, when the owner asks, then the answer is 200 with `photo: null`", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    await moveJob(jobId, "done");
    const signsBefore = s.storage.calls.length;

    const response = await closePhoto(s, s.olive, jobId);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ photo: null });
    expect(s.storage.calls).toHaveLength(signsBefore);
  });

  it("Given a job whose only photo is still pending (never finished) or deleted, when the owner asks, then the answer is 200 with `photo: null`", async () => {
    const s = await shop();
    const pendingJob = await job(s, s.ann);
    await start(s, s.ann, photo(s, pendingJob));
    await moveJob(pendingJob, "done");
    const deletedJob = await job(s, s.ann);
    const deleted = await finishedPhoto(s, s.ann, deletedJob);
    await db.admin`update files.attachments set deleted_at = now() where id = ${deleted}`;
    await moveJob(deletedJob, "done");

    const answers = [
      await closePhoto(s, s.olive, pendingJob),
      await closePhoto(s, s.olive, deletedJob),
    ];

    for (const response of answers) {
      expect(response.status, await response.clone().text()).toBe(200);
      expect(await response.json()).toEqual({ photo: null });
    }
  });

  it("Given a job with two ready photos, when the owner asks, then the newest one is answered", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const older = await finishedPhoto(s, s.ann, jobId);
    const newer = await finishedPhoto(s, s.ann, jobId);
    await db.admin`
      update files.attachments set created_at = now() - interval '1 hour' where id = ${older}`;
    await moveJob(jobId, "done");

    const response = await closePhoto(s, s.olive, jobId);

    expect(response.status, await response.clone().text()).toBe(200);
    const { photo: answer } = (await response.json()) as ClosePhotoAnswer;
    expect(answer?.attachmentId).toBe(newer);
  });

  it("Given a job with a ready receipt file and no photo, when the owner asks, then the answer is 200 with `photo: null`", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const receipt = photo(s, jobId, { kind: "receipt", mimeType: "application/pdf" });
    const started = await start(s, s.ann, receipt);
    expect(started.status, await started.clone().text()).toBe(201);
    await putInStorage(
      "receipts",
      `${s.businessId}/${jobId}/${receipt.id}`,
      90_000,
      "application/pdf",
    );
    const finished = await finish(s, s.ann, receipt.id);
    expect(finished.status, await finished.clone().text()).toBe(200);
    await moveJob(jobId, "done");

    const response = await closePhoto(s, s.olive, jobId);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ photo: null });
  });

  it("Given the tech who took the photo is no longer a member, when the owner asks, then `takenBy` is null and the photo is still answered", async () => {
    const s = await shop();
    const { jobId, photoId } = await doneJobWithPhoto(s);
    await db.admin`
      insert into identity.erased_members (business_id, user_id, erased_at)
      values (${s.businessId}, ${s.ann.userId}, now())`;

    const response = await closePhoto(s, s.olive, jobId);

    expect(response.status, await response.clone().text()).toBe(200);
    const { photo: answer } = (await response.json()) as ClosePhotoAnswer;
    expect(answer?.attachmentId).toBe(photoId);
    expect(answer?.url).toEqual(expect.any(String));
    expect(answer?.takenBy).toBeNull();
  });

  it("Given the same photo, when the owner asks twice, then each answer carries a newly signed link", async () => {
    const s = await shop();
    const { jobId } = await doneJobWithPhoto(s);

    const first = (await (await closePhoto(s, s.olive, jobId)).json()) as ClosePhotoAnswer;
    const second = (await (await closePhoto(s, s.olive, jobId)).json()) as ClosePhotoAnswer;

    expect(first.photo?.url).toEqual(expect.any(String));
    expect(second.photo?.url).toEqual(expect.any(String));
    expect(second.photo?.url).not.toBe(first.photo?.url);
  });
});

describe("close photo permissions (B314)", () => {
  it("Given an owner of business A, when they ask for a close photo of a business B job, then the answer is 404 `not_found`", async () => {
    const a = await shop();
    const b = await shop();
    const { jobId: jobOfB } = await doneJobWithPhoto(b);
    const { jobId: jobOfA } = await doneJobWithPhoto(a);
    const own = await closePhoto(a, a.olive, jobOfA);
    const signsBefore = a.storage.calls.length;

    const answers = [
      await closePhoto(a, a.olive, jobOfB, b.businessId),
      await closePhoto(a, a.olive, jobOfB),
    ];

    // Her own job answers 200, so the 404s are the business check.
    expect(own.status, await own.clone().text()).toBe(200);
    await expectNotFound(answers);
    expect(a.storage.calls).toHaveLength(signsBefore);
  });

  it("Given the tech who closed the job, when they ask for its close photo after the close, then the answer is 404 `not_found` (B170: a tech reads files only of an active own job)", async () => {
    const s = await shop();
    const { jobId } = await doneJobWithPhoto(s);
    const owner = await closePhoto(s, s.olive, jobId);
    const signsBefore = s.storage.calls.length;

    const response = await closePhoto(s, s.ann, jobId);

    expect(owner.status, await owner.clone().text()).toBe(200);
    await expectNotFound([response]);
    expect(s.storage.calls).toHaveLength(signsBefore);
  });

  it("Given a tech, when they ask for the close photo of another tech's job, then the answer is 404 `not_found`", async () => {
    const s = await shop();
    const active = await job(s, s.ann);
    await finishedPhoto(s, s.ann, active);
    const { jobId: done } = await doneJobWithPhoto(s);
    const owner = await closePhoto(s, s.olive, active);
    const signsBefore = s.storage.calls.length;

    const answers = [await closePhoto(s, s.al, active), await closePhoto(s, s.al, done)];

    expect(owner.status, await owner.clone().text()).toBe(200);
    await expectNotFound(answers);
    expect(s.storage.calls).toHaveLength(signsBefore);
  });

  it("Given a member whose `job.view_all` was turned off after the token was issued, when they ask, then the answer is 404 `not_found` (checked live)", async () => {
    const s = await shop();
    const { jobId } = await doneJobWithPhoto(s);
    const office = await officePerson(s, "office", ["job.view_all"]);
    const allowed = await closePhoto(s, office, jobId);
    await db.admin`
      delete from identity.role_permissions
       where business_id = ${s.businessId} and permission_key = 'job.view_all'
         and role_id = (select role_id from identity.memberships
                         where business_id = ${s.businessId} and user_id = ${office.userId})`;
    const signsBefore = s.storage.calls.length;

    const response = await closePhoto(s, office, jobId);

    expect(allowed.status, await allowed.clone().text()).toBe(200);
    await expectNotFound([response]);
    expect(s.storage.calls).toHaveLength(signsBefore);
  });

  it("Given no such job, or a deleted job, when the owner asks, then the answer is 404 `not_found`", async () => {
    const s = await shop();
    const { jobId } = await doneJobWithPhoto(s);
    const before = await closePhoto(s, s.olive, jobId);
    await db.admin`update jobs.jobs set deleted_at = now() where id = ${jobId}`;
    const signsBefore = s.storage.calls.length;

    const answers = [
      await closePhoto(s, s.olive, randomUUID()),
      await closePhoto(s, s.olive, jobId),
    ];

    expect(before.status, await before.clone().text()).toBe(200);
    await expectNotFound(answers);
    expect(s.storage.calls).toHaveLength(signsBefore);
  });
});

// B148: the business logo. One ready logo per business in the private `logos` bucket at
// <business_id>/<logo_id>; the owner manages it (business.manage). The logo link
// PUBLIC_API_URL/logo/<token> answers a 302 to a 300 s read link signed by the LogoReader (the
// fake here; app.ts wires `off` until the credential question is answered).
// Assumed doors: integrations/storage `createFakeLogoReader()` (calls, fail like the Storage fake,
// signRead({ bucket, path, seconds })), AppDeps `logoReader`, files index
// `makeLogoToken(secret, businessId, logoId)` (the token in the logo link).
const LOGO_SECRET = "test-email-link-secret-0123456789abcdef";
const LOGO_API_URL = "https://api.example.com";
const KB = 1024;

interface LogoLine {
  message: string;
  fields: LogFields;
}

/** A logger that keeps every line with its fields (child fields too). */
function keepingLogger(lines: LogoLine[], base: LogFields = {}): Logger {
  const keep = (message: string, fields: LogFields = {}) => {
    lines.push({ message, fields: { ...base, ...fields } });
  };
  return {
    debug: keep,
    info: keep,
    warn: keep,
    error: keep,
    fatal: keep,
    child: (fields) => keepingLogger(lines, { ...base, ...fields }),
  };
}

/** The shop above with its owner Olive, techs Ann and Al, and the fake logo reader on the app. */
async function logoShop() {
  const s = await shop();
  const reader = createFakeLogoReader();
  const lines: LogoLine[] = [];
  const app = db.app({
    storage: s.storage,
    logoReader: reader,
    logger: keepingLogger(lines),
    emailLinks: { secret: LOGO_SECRET, publicApiUrl: LOGO_API_URL },
  } as Parameters<TestDb["app"]>[0]);
  return { ...s, app, reader, lines };
}
type LogoShop = Awaited<ReturnType<typeof logoShop>>;

const logoBody = (overrides: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  fileName: "bright-home-logo.png",
  mimeType: "image/png",
  sizeBytes: 84 * KB,
  ...overrides,
});
const startLogo = (
  s: LogoShop,
  who: Person,
  body: Record<string, unknown>,
  businessId = s.businessId,
) => send(s.app, who.bearer, "POST", `/v1/businesses/${businessId}/logo`, body);
const finishLogo = (s: LogoShop, who: Person, id: string, businessId = s.businessId) =>
  send(s.app, who.bearer, "POST", `/v1/businesses/${businessId}/logo/${id}/finish`);
const readLogo = (s: LogoShop, who: Person, businessId = s.businessId) =>
  send(s.app, who.bearer, "GET", `/v1/businesses/${businessId}/logo`);
const removeLogo = (s: LogoShop, who: Person, businessId = s.businessId) =>
  send(s.app, who.bearer, "DELETE", `/v1/businesses/${businessId}/logo`);
const logoLinkOf = (businessId: string, logoId: string) =>
  `/logo/${makeLogoToken(LOGO_SECRET, businessId, logoId)}`;
const openLogoLink = (s: LogoShop, path: string) => s.app.request(path);

async function logoRows(businessId: string) {
  return db.admin<{ id: string; status: string; uploaded_by: string }[]>`
    select id, status, uploaded_by from files.business_logos
     where business_id = ${businessId} order by created_at, id`;
}

/** Starts, uploads (as Storage would save it) and finishes a logo; gives its id. */
async function finishedLogo(s: LogoShop, size = 84 * KB, mimetype = "image/png") {
  const body = logoBody();
  const started = await startLogo(s, s.olive, body);
  expect(started.status, await started.clone().text()).toBe(201);
  await putInStorage("logos", `${s.businessId}/${body.id}`, size, mimetype);
  const finished = await finishLogo(s, s.olive, body.id);
  expect(finished.status, await finished.clone().text()).toBe(200);
  return body.id;
}

interface LogoAnswer {
  logo: {
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    addedAt: string;
    url: string;
    expiresAt: string;
  } | null;
}
const logoOf = async (response: Response) => ((await response.clone().json()) as LogoAnswer).logo;

const logoAudits = (businessId: string) => db.admin<{ action: string; row: string }[]>`
  select action, to_jsonb(l)::text as row from audit.log l
   where business_id = ${businessId}
     and (table_name like 'files.business_logo%' or action like '%logo%')
   order by occurred_at, id`;

describe("business logo: add and replace (B148)", () => {
  it("Given the owner and an 84 KB PNG, when they start a logo with a new id, then the answer is 201 with `logoId` and a PUT upload link for `logos/<business_id>/<logo_id>`, and the business's current logo is unchanged", async () => {
    const s = await logoShop();
    const old = await finishedLogo(s);
    const body = logoBody();

    const response = await startLogo(s, s.olive, body);

    expect(response.status, await response.clone().text()).toBe(201);
    const answer = (await response.json()) as {
      logoId: string;
      upload: { url: string; method: string };
    };
    expect(answer.logoId).toBe(body.id);
    expect(answer.upload.method).toBe("PUT");
    expect(new URL(answer.upload.url).pathname).toContain(`/logos/${s.businessId}/${body.id}`);
    expect(s.storage.calls.at(-1)).toEqual(
      expect.objectContaining({
        op: "signUpload",
        bucket: "logos",
        path: `${s.businessId}/${body.id}`,
        accessToken: s.olive.bearer,
      }),
    );
    expect((await logoOf(await readLogo(s, s.olive)))?.id).toBe(old);
    expect(await logoRows(s.businessId)).toEqual([
      expect.objectContaining({ id: old, status: "ready" }),
      expect.objectContaining({ id: body.id, status: "pending", uploaded_by: s.olive.userId }),
    ]);
  });

  it("Given a started logo, when the owner starts the same id again, then the answer is 201 with a fresh link and there is still one pending row", async () => {
    const s = await logoShop();
    const body = logoBody();
    const first = await startLogo(s, s.olive, body);

    const again = await startLogo(s, s.olive, body);

    expect(first.status, await first.clone().text()).toBe(201);
    expect(again.status, await again.clone().text()).toBe(201);
    const links = [
      ((await first.json()) as { upload: { url: string } }).upload.url,
      ((await again.json()) as { upload: { url: string } }).upload.url,
    ];
    expect(links[1]).not.toBe(links[0]);
    expect(await logoRows(s.businessId)).toEqual([
      expect.objectContaining({ id: body.id, status: "pending" }),
    ]);
  });

  it('Given `mimeType` is "image/webp", "image/gif" or "application/pdf", when the owner starts a logo, then the answer is 400 `validation_failed` and no row is saved', async () => {
    const s = await logoShop();

    const answers = [];
    for (const mimeType of ["image/webp", "image/gif", "application/pdf"]) {
      answers.push(await startLogo(s, s.olive, logoBody({ mimeType })));
    }

    for (const response of answers) {
      expect(response.status, await response.clone().text()).toBe(400);
      expect(await codeOf(response)).toBe("validation_failed");
    }
    expect(await logoRows(s.businessId)).toEqual([]);
    expect(s.storage.calls).toEqual([]);
  });

  it("Given `sizeBytes` is 2,097,153, when the owner starts a logo, then the answer is 400 `validation_failed` and no row is saved; 2,097,152 is accepted", async () => {
    const s = await logoShop();
    const fits = logoBody({ sizeBytes: 2_097_152 });

    const tooBig = await startLogo(s, s.olive, logoBody({ sizeBytes: 2_097_153 }));
    const atLimit = await startLogo(s, s.olive, fits);

    expect(tooBig.status, await tooBig.clone().text()).toBe(400);
    expect(await codeOf(tooBig)).toBe("validation_failed");
    expect(atLimit.status, await atLimit.clone().text()).toBe(201);
    expect(await logoRows(s.businessId)).toEqual([
      expect.objectContaining({ id: fits.id, status: "pending" }),
    ]);
  });

  it("Given the id belongs to a finished logo, or to a logo of another business or person, when the owner starts it, then the answer is 409 `logo_id_taken`", async () => {
    const a = await logoShop();
    const b = await logoShop();
    const finished = await finishedLogo(a);
    const otherBusiness = logoBody();
    await startLogo(b, b.olive, otherBusiness);
    const otherPerson = logoBody();
    await startLogo(a, a.olive, otherPerson);
    const coOwner = await officePerson(a, "co_owner", ["business.manage"]);

    const answers = [
      await startLogo(a, a.olive, logoBody({ id: finished })),
      await startLogo(a, a.olive, otherBusiness),
      await startLogo(a, coOwner, otherPerson),
    ];

    for (const response of answers) {
      expect(response.status, await response.clone().text()).toBe(409);
      expect(await codeOf(response)).toBe("logo_id_taken");
    }
    expect(await logoRows(b.businessId)).toEqual([
      expect.objectContaining({ id: otherBusiness.id, status: "pending" }),
    ]);
  });

  it("Given the owner started 10 logos in the last hour, when they start an 11th new id, then the answer is 429 `rate_limited` with `Retry-After`; a retry of an id started in the hour still answers 201", async () => {
    const s = await logoShop();
    const started = [];
    for (let i = 0; i < 10; i += 1) {
      const body = logoBody();
      const response = await startLogo(s, s.olive, body);
      expect(response.status, await response.clone().text()).toBe(201);
      started.push(body);
    }

    const eleventh = await startLogo(s, s.olive, logoBody());
    const retry = await startLogo(s, s.olive, started[3] ?? logoBody());

    expect(eleventh.status, await eleventh.clone().text()).toBe(429);
    expect(await codeOf(eleventh)).toBe("rate_limited");
    expect(Number(eleventh.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(retry.status, await retry.clone().text()).toBe(201);
    expect(await logoRows(s.businessId)).toHaveLength(10);
  });

  it("Given Storage is down, when the owner starts a logo, then the answer is 503 `storage_unavailable`", async () => {
    const s = await logoShop();
    s.storage.fail = "unavailable";

    const response = await startLogo(s, s.olive, logoBody());

    expect(response.status, await response.clone().text()).toBe(503);
    expect(await codeOf(response)).toBe("storage_unavailable");
  });

  it("Given the file is in Storage, when the owner finishes the logo, then the answer is 200 with `id`, `fileName`, `mimeType` and `sizeBytes` as Storage saved them, `addedAt` and a read link, and it is the business's logo", async () => {
    const s = await logoShop();
    const body = logoBody({ mimeType: "image/png", sizeBytes: 84 * KB });
    await startLogo(s, s.olive, body);
    await putInStorage("logos", `${s.businessId}/${body.id}`, 83_456, "image/jpeg");

    const response = await finishLogo(s, s.olive, body.id);

    expect(response.status, await response.clone().text()).toBe(200);
    const logo = await logoOf(response);
    expect(logo).toMatchObject({
      id: body.id,
      fileName: "bright-home-logo.png",
      mimeType: "image/jpeg",
      sizeBytes: 83_456,
      addedAt: expect.any(String),
      url: expect.stringContaining(`/logos/${s.businessId}/${body.id}`),
      expiresAt: expect.any(String),
    });
    expect((await logoOf(await readLogo(s, s.olive)))?.id).toBe(body.id);
    expect(await logoRows(s.businessId)).toEqual([
      expect.objectContaining({ id: body.id, status: "ready" }),
    ]);
  });

  it("Given Storage has no file for the logo, when the owner finishes it, then the answer is 409 `file_missing` and the old logo stays the business's logo", async () => {
    const s = await logoShop();
    const old = await finishedLogo(s);
    const body = logoBody();
    await startLogo(s, s.olive, body);

    const response = await finishLogo(s, s.olive, body.id);

    expect(response.status, await response.clone().text()).toBe(409);
    expect(await codeOf(response)).toBe("file_missing");
    expect((await logoOf(await readLogo(s, s.olive)))?.id).toBe(old);
  });

  it("Given a finished logo, when the owner finishes it again, then the answer is 200 with the same logo", async () => {
    const s = await logoShop();
    const body = logoBody();
    await startLogo(s, s.olive, body);
    await putInStorage("logos", `${s.businessId}/${body.id}`, 84 * KB, "image/png");
    const first = await finishLogo(s, s.olive, body.id);

    const second = await finishLogo(s, s.olive, body.id);

    expect(first.status, await first.clone().text()).toBe(200);
    expect(second.status, await second.clone().text()).toBe(200);
    const { url: _a, expiresAt: _b, ...firstLogo } = (await logoOf(first)) ?? {};
    const { url: _c, expiresAt: _d, ...secondLogo } = (await logoOf(second)) ?? {};
    expect(secondLogo).toEqual(firstLogo);
    expect(await logoRows(s.businessId)).toHaveLength(1);
  });

  it("Given the business has logo X, when the owner finishes logo Y, then reading the logo answers Y and X's logo link answers 404", async () => {
    const s = await logoShop();
    const x = await finishedLogo(s);
    const xLink = logoLinkOf(s.businessId, x);
    const before = await openLogoLink(s, xLink);

    const y = await finishedLogo(s);

    expect(before.status).toBe(302);
    expect((await logoOf(await readLogo(s, s.olive)))?.id).toBe(y);
    expect((await openLogoLink(s, xLink)).status).toBe(404);
    expect(await logoRows(s.businessId)).toEqual([
      expect.objectContaining({ id: x, status: "replaced" }),
      expect.objectContaining({ id: y, status: "ready" }),
    ]);
  });

  it("Given the migrations ran, when the `logos` bucket is read, then it is private with a 2 MB limit and PNG and JPEG only, equal to `storageBuckets.logos`", async () => {
    const rows = await readBuckets();

    const logos = rows.find((row) => row.id === "logos");

    expect(logos).toEqual({
      id: "logos",
      public: false,
      file_size_limit: 2 * MB,
      allowed_mime_types: expect.arrayContaining(["image/png", "image/jpeg"]),
    });
    expect([...(logos?.allowed_mime_types ?? [])].sort()).toEqual(
      [...storageBuckets.logos.mimeTypes].sort(),
    );
    expect(storageBuckets.logos.maxBytes).toBe(2 * MB);
  });
});

describe("business logo: read and remove (B148)", () => {
  it("Given a business with no logo, when the owner reads its logo, then the answer is 200 `{ logo: null }`", async () => {
    const s = await logoShop();

    const response = await readLogo(s, s.olive);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ logo: null });
    expect(s.storage.calls).toEqual([]);
  });

  it("Given a business with a logo, when the owner reads it, then the answer is 200 with the logo and a read link that expires in 300 seconds", async () => {
    const s = await logoShop();
    const id = await finishedLogo(s);
    const before = Date.now();

    const response = await readLogo(s, s.olive);

    expect(response.status, await response.clone().text()).toBe(200);
    const logo = await logoOf(response);
    expect(logo).toMatchObject({
      id,
      fileName: "bright-home-logo.png",
      mimeType: "image/png",
      sizeBytes: 84 * KB,
    });
    const ends = Date.parse(String(logo?.expiresAt)) - before;
    expect(ends).toBeGreaterThan(290_000);
    expect(ends).toBeLessThan(310_000);
    expect(s.storage.calls.at(-1)).toEqual(
      expect.objectContaining({
        op: "signRead",
        bucket: "logos",
        path: `${s.businessId}/${id}`,
        accessToken: s.olive.bearer,
        seconds: 300,
      }),
    );
  });

  it("Given Storage is down, when the owner reads a logo the business has, then the answer is 503 `storage_unavailable`", async () => {
    const s = await logoShop();
    await finishedLogo(s);
    s.storage.fail = "unavailable";

    const response = await readLogo(s, s.olive);

    expect(response.status, await response.clone().text()).toBe(503);
    expect(await codeOf(response)).toBe("storage_unavailable");
  });

  it("Given a business with a logo, when the owner removes it, then the answer is 204, reading the logo answers null, and its logo link answers 404", async () => {
    const s = await logoShop();
    const id = await finishedLogo(s);
    const link = logoLinkOf(s.businessId, id);

    const response = await removeLogo(s, s.olive);

    expect(response.status, await response.clone().text()).toBe(204);
    expect(await response.text()).toBe("");
    expect(await (await readLogo(s, s.olive)).json()).toEqual({ logo: null });
    expect((await openLogoLink(s, link)).status).toBe(404);
    expect(await logoRows(s.businessId)).toEqual([
      expect.objectContaining({ id, status: "removed" }),
    ]);
  });

  it("Given a business with no logo, when the owner removes the logo, then the answer is 204 and nothing changes", async () => {
    const s = await logoShop();
    const pending = logoBody();
    await startLogo(s, s.olive, pending);
    const auditsBefore = await logoAudits(s.businessId);

    const response = await removeLogo(s, s.olive);

    expect(response.status, await response.clone().text()).toBe(204);
    expect(await logoRows(s.businessId)).toEqual([
      expect.objectContaining({ id: pending.id, status: "pending" }),
    ]);
    expect(await logoAudits(s.businessId)).toEqual(auditsBefore);
  });

  it("Given the owner finishes or removes a logo, when the audit log is read, then it has one row with the business and the action, and no file name or link", async () => {
    const s = await logoShop();
    const body = logoBody({ fileName: "secret-name-logo.png" });
    await startLogo(s, s.olive, body);
    await putInStorage("logos", `${s.businessId}/${body.id}`, 84 * KB, "image/png");
    const beforeFinish = (await logoAudits(s.businessId)).length;

    await finishLogo(s, s.olive, body.id);
    const afterFinish = await logoAudits(s.businessId);
    await removeLogo(s, s.olive);
    const afterRemove = await logoAudits(s.businessId);

    expect(afterFinish.length - beforeFinish).toBe(1);
    expect(afterRemove.length - afterFinish.length).toBe(1);
    const added = afterRemove.slice(beforeFinish);
    expect(new Set(added.map((row) => row.action)).size).toBe(2);
    for (const row of added) {
      expect(row.row).toContain(s.businessId);
      expect(row.row).not.toContain("secret-name-logo");
      expect(row.row).not.toMatch(/https?:\/\//);
      expect(row.row).not.toContain("/logo/");
    }
  });
});

describe("logo link (B148)", () => {
  it("Given the business's current logo, when anyone opens its logo link, then the answer is 302 to a read link of that file that expires in 300 seconds, with `Cache-Control: private, max-age=60`, `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex`", async () => {
    const s = await logoShop();
    const id = await finishedLogo(s);

    const response = await openLogoLink(s, logoLinkOf(s.businessId, id));

    expect(response.status).toBe(302);
    expect(s.reader.calls).toEqual([
      expect.objectContaining({ bucket: "logos", path: `${s.businessId}/${id}`, seconds: 300 }),
    ]);
    const location = String(response.headers.get("Location"));
    expect(location).toContain(`/logos/${s.businessId}/${id}`);
    expect(response.headers.get("Cache-Control")).toBe("private, max-age=60");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  });

  it("Given a token we did not make, a changed token, a receipt token or an unsubscribe token, when it is opened as a logo link, then the answer is 404 and no link is signed", async () => {
    const s = await logoShop();
    const id = await finishedLogo(s);
    const good = makeLogoToken(LOGO_SECRET, s.businessId, id);
    const middle = Math.floor(good.length / 2);
    const changed = `${good.slice(0, middle)}${good[middle] === "A" ? "B" : "A"}${good.slice(middle + 1)}`;
    const tokens = [
      makeLogoToken("other-email-link-secret-0123456789abcdef", s.businessId, id),
      "v1.not-a-real-token",
      changed,
      makeReceiptToken(LOGO_SECRET, s.businessId, id),
      makeUnsubscribeToken(LOGO_SECRET, s.businessId, "maria@example.com"),
    ];

    const answers = [];
    for (const token of tokens) answers.push(await openLogoLink(s, `/logo/${token}`));

    expect(answers.map((response) => response.status)).toEqual([404, 404, 404, 404, 404]);
    expect(s.reader.calls).toEqual([]);
  });

  it("Given the logo was replaced or removed, or the business was removed, when its logo link is opened, then the answer is 404", async () => {
    const replaced = await logoShop();
    const old = await finishedLogo(replaced);
    await finishedLogo(replaced);
    const removed = await logoShop();
    const gone = await finishedLogo(removed);
    await removeLogo(removed, removed.olive);
    const closed = await logoShop();
    const kept = await finishedLogo(closed);
    await db.admin`update identity.businesses set deleted_at = now() where id = ${closed.businessId}`;

    const answers = [
      await openLogoLink(replaced, logoLinkOf(replaced.businessId, old)),
      await openLogoLink(removed, logoLinkOf(removed.businessId, gone)),
      await openLogoLink(closed, logoLinkOf(closed.businessId, kept)),
    ];

    expect(answers.map((response) => response.status)).toEqual([404, 404, 404]);
    expect([...replaced.reader.calls, ...removed.reader.calls, ...closed.reader.calls]).toEqual([]);
  });

  it("Given Storage is down, when a current logo link is opened, then the answer is 503", async () => {
    const s = await logoShop();
    const id = await finishedLogo(s);
    s.reader.fail = "unavailable";

    const response = await openLogoLink(s, logoLinkOf(s.businessId, id));

    expect(response.status).toBe(503);
  });

  it("Given the same logo, when its link is made twice, then both links are the same (a retried email has the same body)", async () => {
    const s = await logoShop();
    const id = await finishedLogo(s);

    const first = logoLinkOf(s.businessId, id);
    const second = logoLinkOf(s.businessId, id);

    expect(second).toBe(first);
    expect((await openLogoLink(s, second)).status).toBe(302);
  });

  it("Given any logo link answer, when the logs are read, then they hold no token, logo link or signed link", async () => {
    const s = await logoShop();
    const id = await finishedLogo(s);
    const token = makeLogoToken(LOGO_SECRET, s.businessId, id);
    const found = await openLogoLink(s, `/logo/${token}`);
    const signed = String(found.headers.get("Location"));
    await openLogoLink(s, "/logo/v1.not-a-real-token");
    s.reader.fail = "unavailable";
    await openLogoLink(s, `/logo/${token}`);

    const logged = JSON.stringify(s.lines);

    expect(found.status).toBe(302);
    expect(s.lines.length).toBeGreaterThan(0);
    expect(logged).not.toContain(token);
    expect(logged).not.toContain("v1.not-a-real-token");
    expect(logged).not.toContain(signed);
    expect(logged).not.toContain("storage.fake.invalid");
  });
});

// B318: the logo link with the real Supabase logo reader (secret key, `logos` only), built by
// `createLogoReader(config, { fetch })` with a fake Storage answer. No network.
// Spec: agent-os/specs/2026-12-21-2227-logo-reader
const READER_URL = "https://abc.supabase.co";
const READER_KEY = "sb_secret_fake_reader_key";

/** The real logo reader on a fake Storage that signs every `logos` path; keeps each request. */
function supabaseLogoReader(answer: "ok" | "down" = "ok") {
  const calls: { method: string; path: string; body: unknown; apikey: string | null }[] = [];
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    const path = decodeURIComponent(url.pathname);
    calls.push({
      method: (init?.method ?? "GET").toUpperCase(),
      path,
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      apikey: new Headers(init?.headers).get("apikey"),
    });
    if (answer === "down") return new Response("{}", { status: 503 });
    const signed = `${path.replace("/storage/v1", "")}?token=signed-logo-token-${calls.length}`;
    return Response.json({ signedURL: signed });
  }) as typeof globalThis.fetch;
  const make = (storageIntegration as unknown as Record<string, unknown>).createLogoReader as
    | ((config: unknown, deps: { fetch: typeof globalThis.fetch }) => LogoReader)
    | undefined;
  if (!make) throw new Error("createLogoReader is not exported from integrations/storage");
  const reader = make(
    loadConfig({
      TRUSTED_PROXY_COUNT: "1",
      LIMITS_HMAC_SECRET: "l".repeat(32),
      RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
      STORAGE_PROVIDER: "supabase",
      SUPABASE_URL: READER_URL,
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fake_test_key",
      SUPABASE_SECRET_KEY: READER_KEY,
    }),
    { fetch },
  );
  return { reader, calls };
}

/** The logo shop, with the real reader in place of the fake. */
async function readerOnShop(answer: "ok" | "down" = "ok") {
  const s = await shop();
  const { reader, calls } = supabaseLogoReader(answer);
  const lines: LogoLine[] = [];
  const app = db.app({
    storage: s.storage,
    logoReader: reader,
    logger: keepingLogger(lines),
    emailLinks: { secret: LOGO_SECRET, publicApiUrl: LOGO_API_URL },
  } as Parameters<TestDb["app"]>[0]);
  return { ...s, app, reader: createFakeLogoReader(), lines, readerCalls: calls };
}

describe("logo link with the reader on (B318)", () => {
  it("Given the reader is on and the business's current logo, when its logo link is opened, then the answer is 302 to a link the reader signed for `logos/<business_id>/<logo_id>` for 300 seconds, with the B148 headers", async () => {
    const s = await readerOnShop();
    const id = await finishedLogo(s);

    const response = await openLogoLink(s, logoLinkOf(s.businessId, id));

    expect(response.status).toBe(302);
    expect(s.readerCalls).toEqual([
      {
        method: "POST",
        path: `/storage/v1/object/sign/logos/${s.businessId}/${id}`,
        body: { expiresIn: 300 },
        apikey: READER_KEY,
      },
    ]);
    const location = new URL(String(response.headers.get("Location")));
    expect(location.origin).toBe(READER_URL);
    expect(location.pathname).toBe(`/storage/v1/object/sign/logos/${s.businessId}/${id}`);
    expect(response.headers.get("Cache-Control")).toBe("private, max-age=60");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  });

  it("Given the reader is on, when a logo link is opened, answered or fails, then the logs hold no secret key, token, logo link or signed link", async () => {
    const s = await readerOnShop();
    const id = await finishedLogo(s);
    const token = makeLogoToken(LOGO_SECRET, s.businessId, id);
    const found = await openLogoLink(s, `/logo/${token}`);
    const signed = String(found.headers.get("Location"));
    await openLogoLink(s, "/logo/v1.not-a-real-token");
    const down = await readerOnShop("down");
    const downId = await finishedLogo(down);
    const downToken = makeLogoToken(LOGO_SECRET, down.businessId, downId);
    const failed = await openLogoLink(down, `/logo/${downToken}`);

    const logged = JSON.stringify([...s.lines, ...down.lines]);

    expect(found.status).toBe(302);
    expect(failed.status).toBe(503);
    expect(logged).not.toContain(READER_KEY);
    expect(logged).not.toContain(token);
    expect(logged).not.toContain(downToken);
    expect(logged).not.toContain("v1.not-a-real-token");
    expect(logged).not.toContain(signed);
    expect(logged).not.toContain("signed-logo-token");
  });
});

describe("business logo permissions (B148)", () => {
  it("Given a tech or dispatcher of business A, when they read, start, finish or remove A's logo, then they get 403 `permission_denied` and nothing changes", async () => {
    const s = await logoShop();
    const current = await finishedLogo(s);
    const pending = logoBody();
    await startLogo(s, s.olive, pending);
    await putInStorage("logos", `${s.businessId}/${pending.id}`, 84 * KB, "image/png");
    const dispatcher = await officePerson(s, "dispatcher", ["job.view_all", "job.assign"]);
    const rowsBefore = await logoRows(s.businessId);
    const callsBefore = s.storage.calls.length;

    const answers = [];
    for (const who of [s.ann, dispatcher]) {
      answers.push(
        await readLogo(s, who),
        await startLogo(s, who, logoBody()),
        await finishLogo(s, who, pending.id),
        await removeLogo(s, who),
      );
    }

    for (const response of answers) {
      expect(response.status, await response.clone().text()).toBe(403);
      expect(await codeOf(response)).toBe("permission_denied");
    }
    expect(await logoRows(s.businessId)).toEqual(rowsBefore);
    expect(s.storage.calls).toHaveLength(callsBefore);
    expect((await logoOf(await readLogo(s, s.olive)))?.id).toBe(current);
  });

  it("Given the owner of business B, when they read, start, finish or remove business A's logo, then they get 404 `not_found`", async () => {
    const a = await logoShop();
    const b = await logoShop();
    const current = await finishedLogo(a);
    const pending = logoBody();
    await startLogo(a, a.olive, pending);
    await putInStorage("logos", `${a.businessId}/${pending.id}`, 84 * KB, "image/png");
    const rowsBefore = await logoRows(a.businessId);

    const answers = [
      await readLogo(b, b.olive, a.businessId),
      await startLogo(b, b.olive, logoBody(), a.businessId),
      await finishLogo(b, b.olive, pending.id, a.businessId),
      await removeLogo(b, b.olive, a.businessId),
    ];

    await expectNotFound(answers);
    expect(await logoRows(a.businessId)).toEqual(rowsBefore);
    expect((await logoOf(await readLogo(a, a.olive)))?.id).toBe(current);
  });
});

// B500. Spec: agent-os/specs/2026-12-23-2335-photo-upload-try-again. The real Storage adapter
// answers the upload link here, over a fake fetch, so the whole way from Storage's body is tested.
const DUPLICATE = { statusCode: "409", error: "Duplicate", message: "The resource already exists" };

/** The same app and database, with Storage saying `body` (HTTP 400) to every upload link. */
function refusingLinks<S extends Shop>(
  s: S,
  body: Record<string, unknown>,
  deps: Record<string, unknown> = {},
): S {
  const real = createSupabaseFileStorage({
    url: "https://abc.supabase.co",
    publishableKey: "sb_publishable_fake_test_key",
    fetch: (async () => new Response(JSON.stringify(body), { status: 400 })) as typeof fetch,
  });
  const app = db.app({
    ...deps,
    storage: { ...s.storage, signUpload: real.signUpload },
  } as Parameters<TestDb["app"]>[0]);
  return { ...s, app };
}

/** Ann's photo: started, its file in Storage, never finished (the PUT's answer was lost). */
async function lostPhoto() {
  const s = await shop();
  const jobId = await job(s, s.ann);
  const body = photo(s, jobId);
  const started = await start(s, s.ann, body);
  expect(started.status, await started.clone().text()).toBe(201);
  await putInStorage("job-media", `${s.businessId}/${jobId}/${body.id}`);
  return { s, jobId, body };
}

describe("try again after a lost answer (B500)", () => {
  it("Given a pending photo whose file is in Storage, when the same person starts it again, then the answer is 409 `attachment_id_taken`, and finish then answers it as ready", async () => {
    const { s, body } = await lostPhoto();
    const hosted = refusingLinks(s, DUPLICATE);

    const again = await start(hosted, s.ann, body);
    const finished = await finish(hosted, s.ann, body.id);

    expect(again.status, await again.clone().text()).toBe(409);
    expect(await codeOf(again)).toBe("attachment_id_taken");
    expect(finished.status, await finished.clone().text()).toBe(200);
    expect((await rowsOf(body.id))[0]?.state).toBe("ready");
  });

  it("Given Storage refuses the link for any other reason, when a photo is started, then the answer is still 404 `not_found`", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const hosted = refusingLinks(s, { statusCode: "409", error: "InvalidRequest" });

    const response = await start(hosted, s.ann, photo(s, jobId));

    expect(response.status, await response.clone().text()).toBe(404);
    expect(await codeOf(response)).toBe("not_found");
  });

  it("Given a logo whose file is in Storage, when its id is started again, then the answer is still 404 `not_found`", async () => {
    const s = await logoShop();
    const body = logoBody();
    const started = await startLogo(s, s.olive, body);
    expect(started.status, await started.clone().text()).toBe(201);
    await putInStorage("logos", `${s.businessId}/${body.id}`, body.sizeBytes, body.mimeType);
    const hosted = refusingLinks(s, DUPLICATE, { logoReader: s.reader });

    const again = await startLogo(hosted, s.olive, body);

    expect(again.status, await again.clone().text()).toBe(404);
    expect(await codeOf(again)).toBe("not_found");
  });

  it("Given another person, or a person of business B, when they start a photo id whose file is in Storage, then they get what they get today (409 `attachment_id_taken` or 404) and can't finish it (404)", async () => {
    const { s, body } = await lostPhoto();
    const other = await shop();
    const otherJobId = await job(other, other.ann);
    const hosted = refusingLinks(s, DUPLICATE);
    const hostedOther = refusingLinks(other, DUPLICATE);

    const starts = {
      owner: await start(hosted, s.olive, body),
      otherTech: await start(hosted, s.al, body),
      businessBNamingA: await start(hostedOther, other.ann, body),
      businessBOwnJob: await start(
        hostedOther,
        other.ann,
        photo(other, otherJobId, { id: body.id }),
      ),
    };
    const finishes = [
      await finish(hosted, s.olive, body.id),
      await finish(hosted, s.al, body.id),
      await finish(hostedOther, other.ann, body.id, s.businessId),
      await finish(hostedOther, other.ann, body.id),
    ];

    expect(
      Object.fromEntries(Object.entries(starts).map(([who, answer]) => [who, answer.status])),
    ).toEqual({ owner: 409, otherTech: 404, businessBNamingA: 404, businessBOwnJob: 409 });
    for (const response of finishes) {
      expect(response.status, await response.clone().text()).toBe(404);
    }
    expect((await rowsOf(body.id))[0]?.state).toBe("pending");
  });
});

// Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B577). Al is the spec's Mike.
describe("a photo is for the tech the person saw (B577)", () => {
  const giveToMike = async (s: Shop, jobId: string) => {
    const given = await send(s.app, s.olive.bearer, "POST", `/v1/jobs/${jobId}/take-back`, {
      businessId: s.businessId,
      techId: s.al.userId,
      allowOverlap: true,
    });
    expect(given.status, await given.clone().text()).toBe(200);
  };
  const expectRefused = async (response: Response, code: string) => {
    expect(response.status, await response.clone().text()).toBe(409);
    expect(await codeOf(response)).toBe(code);
  };

  it("Given Olive's own job, when she starts a photo with her id as `techId`, then she gets a link", async () => {
    const s = await shop();
    const jobId = await job(s, s.olive);
    const body = photo(s, jobId, { techId: s.olive.userId });

    const response = await start(s, s.olive, body);

    expect(response.status, await response.clone().text()).toBe(201);
    expect((await rowsOf(body.id))[0]?.state).toBe("pending");
  });

  it("Given a job that is Mike's now, or nobody's, when Olive starts a photo with her id, then 409 `job_tech_changed`, no row is saved and nothing is signed", async () => {
    const s = await shop();
    const mikes = await job(s, s.olive);
    await giveToMike(s, mikes);
    const nobodys = await job(s);

    for (const jobId of [mikes, nobodys]) {
      const body = photo(s, jobId, { techId: s.olive.userId });
      const response = await start(s, s.olive, body);

      await expectRefused(response, "job_tech_changed");
      expect(await rowsOf(body.id)).toHaveLength(0);
    }
    expect(s.storage.calls).toEqual([]);
  });

  it("Given Mike's job, when Olive starts a photo with no `techId`, then she gets a link, as today", async () => {
    const s = await shop();
    const jobId = await job(s, s.al);

    const response = await start(s, s.olive, photo(s, jobId));

    expect(response.status, await response.clone().text()).toBe(201);
  });

  it("Given Olive's pending photo of a job that went to Mike, when she starts it again with her id, then 409 `job_tech_changed` and the row stays pending", async () => {
    const s = await shop();
    const jobId = await job(s, s.olive);
    const body = photo(s, jobId, { techId: s.olive.userId });
    expect((await start(s, s.olive, body)).status).toBe(201);
    await giveToMike(s, jobId);

    const again = await start(s, s.olive, body);

    await expectRefused(again, "job_tech_changed");
    expect((await rowsOf(body.id)).map((row) => row.state)).toEqual(["pending"]);
  });

  it("Given Olive's finished photo of a job that went to Mike, when she starts it again with her id, then 409 `attachment_id_taken`, and finish answers the photo", async () => {
    const s = await shop();
    const jobId = await job(s, s.olive);
    const id = await finishedPhoto(s, s.olive, jobId);
    await giveToMike(s, jobId);

    const again = await start(s, s.olive, photo(s, jobId, { id, techId: s.olive.userId }));
    const finished = await finish(s, s.olive, id);

    await expectRefused(again, "attachment_id_taken");
    expect(finished.status, await finished.clone().text()).toBe(200);
    expect(await finished.json()).toMatchObject({ attachment: { id } });
  });

  it("Given Ann (no `job.view_all`) and Mike's job, when she starts a photo with her own id or Mike's, then 404", async () => {
    const s = await shop();
    const jobId = await job(s, s.al);

    for (const techId of [s.ann.userId, s.al.userId]) {
      const response = await start(s, s.ann, photo(s, jobId, { techId }));

      expect(response.status, await response.clone().text()).toBe(404);
      expect(await codeOf(response)).toBe("not_found");
    }
  });

  it("Given a job of another business, when Olive starts a photo with a `techId`, then 404", async () => {
    const s = await shop();
    const other = await shop();
    const jobId = await job(other, other.ann);
    const bodies = [
      photo(s, jobId, { techId: s.olive.userId }),
      photo(other, jobId, { techId: other.ann.userId }),
    ];

    for (const body of bodies) {
      const response = await start(s, s.olive, body);

      expect(response.status, await response.clone().text()).toBe(404);
      expect(await codeOf(response)).toBe("not_found");
    }
  });
});

// B684. Spec: agent-os/specs/2026-12-25-2350-paid-features/b684.md (Photos, Permissions)
/** Photos counted this month for the business. */
async function photosCounted(businessId: string) {
  const [row] = await db.admin<{ n: number }[]>`
    select coalesce(sum(used), 0)::int as n from billing.usage
     where feature = 'photos' and business_id = ${businessId}`;
  return row?.n ?? 0;
}

describe("photos are counted (B684)", () => {
  afterEach(async () => {
    await db.admin`
      update billing.plan_features set is_on = true, month_limit = null
       where plan = 'early_access' and feature = 'photos'`;
    await db.admin`update billing.features set paused_since = null where key = 'photos'`;
  });

  it("Given a photo and a receipt photo, when each is finished, then the business's month has 2 photos", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    await finishedPhoto(s, s.ann, jobId);
    const receipt = photo(s, jobId, { kind: "receipt" });
    await start(s, s.ann, receipt);
    await putInStorage("receipts", `${s.businessId}/${jobId}/${receipt.id}`);

    const response = await finish(s, s.ann, receipt.id);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await photosCounted(s.businessId)).toBe(2);
  });

  it("Given a finished photo, when it is finished again, also at once, then one is counted", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const body = photo(s, jobId);
    await start(s, s.ann, body);
    await putInStorage("job-media", `${s.businessId}/${jobId}/${body.id}`);

    const atOnce = await Promise.all([finish(s, s.ann, body.id), finish(s, s.ann, body.id)]);
    const again = await finish(s, s.ann, body.id);

    expect([...atOnce, again].map((r) => r.status)).toEqual([200, 200, 200]);
    expect(await photosCounted(s.businessId)).toBe(1);
  });

  it("Given a photo that was started but whose file is not there, when it is finished, then nothing is counted", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const body = photo(s, jobId);
    await start(s, s.ann, body);

    const missing = await finish(s, s.ann, body.id);
    const whileMissing = await photosCounted(s.businessId);
    await putInStorage("job-media", `${s.businessId}/${jobId}/${body.id}`);
    await finish(s, s.ann, body.id);

    expect(missing.status).toBe(409);
    expect([whileMissing, await photosCounted(s.businessId)]).toEqual([0, 1]);
  });

  it("Given photos over any number, when one is added, then it is saved, and it is counted", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    await db.admin`
      update billing.plan_features set month_limit = 1
       where plan = 'early_access' and feature = 'photos'`;
    await finishedPhoto(s, s.ann, jobId);

    const over = await finishedPhoto(s, s.ann, jobId);

    expect((await rowsOf(over))[0]?.state).toBe("ready");
    expect(await photosCounted(s.businessId)).toBe(2);
  });

  it("Given photos are off in the plan or paused, when one is added, then it is saved", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    await db.admin`
      update billing.plan_features set is_on = false
       where plan = 'early_access' and feature = 'photos'`;
    const off = await finishedPhoto(s, s.ann, jobId);
    await db.admin`
      update billing.plan_features set is_on = true
       where plan = 'early_access' and feature = 'photos'`;
    await db.admin`update billing.features set paused_since = now() where key = 'photos'`;
    const paused = await finishedPhoto(s, s.ann, jobId);
    await db.admin`update billing.features set paused_since = null where key = 'photos'`;

    await finishedPhoto(s, s.ann, jobId);

    expect([(await rowsOf(off))[0]?.state, (await rowsOf(paused))[0]?.state]).toEqual([
      "ready",
      "ready",
    ]);
    // Only the one added with photos on.
    expect(await photosCounted(s.businessId)).toBe(1);
  });

  it("Given a photo that is deleted, when the month is read, then the count stays", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const id = await finishedPhoto(s, s.ann, jobId);

    await db.admin`update files.attachments set deleted_at = now() where id = ${id}`;

    expect(await photosCounted(s.businessId)).toBe(1);
  });

  it("Given a logo, when it is finished, then no photo is counted", async () => {
    const s = await logoShop();

    await finishedLogo(s);
    const afterLogo = await photosCounted(s.businessId);
    await finishedPhoto(s, s.ann, await job(s, s.ann));

    expect([afterLogo, await photosCounted(s.businessId)]).toEqual([0, 1]);
  });

  it("Given a tech with no `business.manage`, when they finish a photo on their job, then it counts for the job's business and the answer names no plan, count or limit", async () => {
    const s = await shop();
    const jobId = await job(s, s.ann);
    const body = photo(s, jobId);
    await start(s, s.ann, body);
    await putInStorage("job-media", `${s.businessId}/${jobId}/${body.id}`);

    const response = await finish(s, s.ann, body.id);

    const answer = (await response.json()) as { attachment: Record<string, unknown> };
    expect(response.status).toBe(200);
    expect(Object.keys(answer)).toEqual(["attachment"]);
    expect(Object.keys(answer.attachment).sort()).toEqual(
      [
        "businessId",
        "createdAt",
        "id",
        "jobId",
        "kind",
        "mimeType",
        "sha256",
        "sizeBytes",
        "uploadedBy",
      ].sort(),
    );
    expect(await photosCounted(s.businessId)).toBe(1);
  });

  it("Given a member of business B, when they finish a photo of business A, then the answer is 404 and neither business is counted", async () => {
    const a = await shop();
    const b = await shop();
    const jobId = await job(a, a.ann);
    const body = photo(a, jobId);
    await start(a, a.ann, body);
    await putInStorage("job-media", `${a.businessId}/${jobId}/${body.id}`);

    const named = await finish(b, b.olive, body.id, a.businessId);
    const own = await finish(b, b.olive, body.id);
    const refused = [await photosCounted(a.businessId), await photosCounted(b.businessId)];
    await finish(a, a.ann, body.id);

    expect([named.status, own.status]).toEqual([404, 404]);
    expect(refused).toEqual([0, 0]);
    expect([await photosCounted(a.businessId), await photosCounted(b.businessId)]).toEqual([1, 0]);
  });
});
