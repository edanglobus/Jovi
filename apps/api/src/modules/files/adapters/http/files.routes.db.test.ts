// Spec: agent-os/specs/2026-12-15-1030-storage-base, 2026-12-15-1600-upload-limits (B202) and
// 2026-12-21-0631-close-photo-view (B314: the close photo of a done job).
// The buckets, and the files routes on a real Postgres with the fake Storage: rows, live rights
// (jobs.file_access), what Storage saved, the pending cap.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { type ApiError, storageBuckets } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeFileStorage } from "../../../../integrations/storage";
import { startTestDb, type TestDb } from "../../../../platform/testing";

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
     where id in ('job-media', 'receipts', 'exports', 'imports')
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
