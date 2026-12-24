// Postgres side of FilesRepo: files.start_upload, finish_upload, read_target, job_attachments
// (migrations 20261215103200, B170, and 20261215174100, B202) and close_photo (B314). Each runs as the caller; the
// functions check rights live.
import { type Attachment, attachmentKinds } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import { asCallerOrRefused, Refused } from "../../../../platform/idempotency";
import {
  MAX_PENDING_PER_JOB,
  MAX_PENDING_PER_USER,
  PENDING_COUNT_HOURS,
} from "../../application/limits";
import type {
  ClosePhotoAnswer,
  FilesRepo,
  FinishAnswer,
  JobFilesAnswer,
  StartAnswer,
} from "../../application/ports";

const attachmentFields = {
  id: z.uuid(),
  business_id: z.uuid(),
  job_id: z.uuid(),
  kind: z.enum(attachmentKinds),
  mime_type: z.string(),
  size_bytes: z.int(),
  sha256: z.string(),
  uploaded_by: z.uuid(),
  created_at: z.string(),
};
type AttachmentRow = z.infer<z.ZodObject<typeof attachmentFields>>;

const toAttachment = (a: AttachmentRow): Attachment => ({
  id: a.id,
  businessId: a.business_id,
  jobId: a.job_id,
  kind: a.kind,
  mimeType: a.mime_type,
  sizeBytes: a.size_bytes,
  sha256: a.sha256,
  uploadedBy: a.uploaded_by,
  createdAt: utcTime.parse(a.created_at),
});

const startAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("started"),
    bucket: z.string(),
    path: z.string(),
    /** The job's tech now; null when nobody has it. */
    tech_id: z.uuid().nullable(),
  }),
  z.object({ outcome: z.enum(["taken", "not_found"]) }),
  z.object({ outcome: z.literal("too_many_pending"), limit: z.enum(["job", "user"]) }),
]);

const finishAnswer = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("finished"), ...attachmentFields })
    .transform((a): FinishAnswer => ({ outcome: "finished", attachment: toAttachment(a) })),
  z.object({ outcome: z.enum(["missing", "not_found"]) }),
]);

const readAnswer = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("found"), bucket: z.string(), path: z.string() })
    .transform(({ bucket, path }) => ({ bucket, path })),
  z.object({ outcome: z.literal("not_found") }).transform(() => null),
]);

const listAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("found"), items: z.array(z.object(attachmentFields)) }).transform(
    ({ items }): JobFilesAnswer =>
      // The cursor keeps the database's own text, so microseconds survive.
      items.map((a) => ({ at: a.created_at, item: toAttachment(a) })),
  ),
  z.object({ outcome: z.literal("not_found") }).transform(() => null),
]);

const closePhotoAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("found"),
      id: z.uuid(),
      bucket: z.string(),
      path: z.string(),
      created_at: utcTime,
      taker_name: z.string().nullable(),
    })
    .transform(
      (p): ClosePhotoAnswer => ({
        id: p.id,
        bucket: p.bucket,
        path: p.path,
        takenAt: p.created_at,
        takenBy: p.taker_name,
      }),
    ),
  z.object({ outcome: z.literal("none") }).transform((): ClosePhotoAnswer => "none"),
  z.object({ outcome: z.literal("not_found") }).transform((): ClosePhotoAnswer => null),
]);

export function createFilesRepo(db: Db): FilesRepo {
  const answer = <T>(userId: string, text: string, params: unknown[], schema: z.ZodType<T>) =>
    db.asCaller(userId, async (query) => {
      const [row] = await query<{ answer: unknown }>(text, params);
      return schema.parse(row?.answer);
    });
  return {
    start: async (userId, r): Promise<StartAnswer> => {
      const done = await asCallerOrRefused(db, userId, async (query): Promise<StartAnswer> => {
        const [row] = await query<{ answer: unknown }>(
          "select files.start_upload($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) as answer",
          [
            r.businessId,
            r.id,
            r.jobId,
            r.kind,
            r.mimeType,
            r.sizeBytes,
            r.sha256,
            MAX_PENDING_PER_JOB,
            MAX_PENDING_PER_USER,
            PENDING_COUNT_HOURS,
          ],
        );
        const started = startAnswer.parse(row?.answer);
        if (started.outcome !== "started") return started;
        const { tech_id: techId, ...target } = started;
        // Thrown, so a new pending row is not kept (B577).
        if (r.techId !== undefined && r.techId !== techId) throw new Refused("job_tech_changed");
        return target;
      });
      return done.ok ? done.value : { outcome: "job_tech_changed" };
    },
    finish: (userId, businessId, attachmentId) =>
      answer(
        userId,
        "select files.finish_upload($1, $2) as answer",
        [businessId, attachmentId],
        finishAnswer,
      ),
    readTarget: (userId, businessId, attachmentId) =>
      answer(
        userId,
        "select files.read_target($1, $2) as answer",
        [businessId, attachmentId],
        readAnswer,
      ),
    jobFiles: (userId, r) =>
      answer(
        userId,
        "select files.job_attachments($1, $2, $3, $4, $5) as answer",
        [r.businessId, r.jobId, r.after?.at ?? null, r.after?.id ?? null, r.rows],
        listAnswer,
      ),
    closePhoto: (userId, businessId, jobId) =>
      answer(
        userId,
        "select files.close_photo($1, $2) as answer",
        [businessId, jobId],
        closePhotoAnswer,
      ),
  };
}
