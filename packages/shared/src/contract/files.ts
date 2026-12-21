// Files routes and shapes: attachments on a job. The phone sends the file straight to Storage
// with a signed link; the API only checks rights, keeps the row and mints links.
// Spec: agent-os/specs/2026-12-15-1030-storage-base
import { z } from "zod";
import { defineRoute, pageOf, pageQuerySchema } from "./route";

const MB = 1024 * 1024;
const imageTypes = ["image/jpeg", "image/png", "image/webp", "image/heic"] as const;
const xlsxType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * The four private buckets (product spec 8) and their limits. Storage refuses bigger files or
 * other types; the API checks the same numbers first. The migration holds the same values.
 */
export const storageBuckets = {
  "job-media": { maxBytes: 5 * MB, mimeTypes: imageTypes },
  receipts: { maxBytes: 10 * MB, mimeTypes: [...imageTypes, "application/pdf"] },
  exports: { maxBytes: 50 * MB, mimeTypes: [xlsxType, "text/csv", "application/pdf"] },
  imports: { maxBytes: 10 * MB, mimeTypes: [xlsxType, "text/csv"] },
} as const;
export type StorageBucket = keyof typeof storageBuckets;

/** What a job file is. Each kind lives in one bucket. */
export const attachmentKinds = ["photo", "receipt"] as const;
export type AttachmentKind = (typeof attachmentKinds)[number];
export const attachmentBucket = {
  photo: "job-media",
  receipt: "receipts",
} as const satisfies Record<AttachmentKind, StorageBucket>;

/** A read link works this long (scale-1000.md: short-lived, minutes). */
export const ATTACHMENT_LINK_SECONDS = 300;

const allJobFileTypes = [
  ...new Set(
    attachmentKinds.flatMap((kind) => [...storageBuckets[attachmentBucket[kind]].mimeTypes]),
  ),
] as [string, ...string[]];
const biggestJobFile = Math.max(
  ...attachmentKinds.map((kind) => storageBuckets[attachmentBucket[kind]].maxBytes),
);

export const attachmentSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  jobId: z.uuid(),
  kind: z.enum(attachmentKinds),
  mimeType: z.string(),
  sizeBytes: z.int().describe("As Storage saved it, after the upload is finished"),
  sha256: z.string().describe("Hex hash the phone sent; the API does not check it"),
  uploadedBy: z.uuid(),
  createdAt: z.iso.datetime(),
});
export type Attachment = z.infer<typeof attachmentSchema>;

/** Where the phone sends the file: a PUT of the raw bytes, no other header needed. */
export const uploadLinkSchema = z.object({
  url: z.url(),
  method: z.literal("PUT"),
  expiresAt: z.iso.datetime(),
});

const notFound = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business, or no such job or file they may use",
} as const;
const storageDown = {
  status: 503,
  code: "storage_unavailable",
  when: "Storage could not be reached, or is not set up here (staging, prod). Nothing was signed; retry",
} as const;

export const startAttachmentUpload = defineRoute({
  id: "startAttachmentUpload",
  method: "post",
  path: "/v1/attachments",
  tag: "files",
  summary:
    "Start a file on a job: saves the row and answers a signed Storage link the phone uploads to. The same id again answers a fresh link",
  access: "job.update_status",
  body: z.object({
    id: z.uuid().describe("Made on the phone, so a retry or a late offline upload reuses it"),
    businessId: z.uuid(),
    jobId: z.uuid(),
    kind: z.enum(attachmentKinds),
    mimeType: z.enum(allJobFileTypes).describe("Must be allowed for the kind's bucket"),
    sizeBytes: z.int().min(1).max(biggestJobFile).describe("Must fit the kind's bucket"),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
  }),
  response: {
    status: 201,
    schema: z.object({ attachmentId: z.uuid(), upload: uploadLinkSchema }),
  },
  errors: [
    notFound,
    {
      status: 409,
      code: "attachment_id_taken",
      when: "The id is already used for another job, kind or person, or the file is finished",
    },
    {
      status: 429,
      code: "rate_limited",
      when: "Too many new files started by this caller in a short time (B202), or too many retries of one file id (B223). Retries of an id started in the window spend no start. Retry-After gives the seconds to wait",
    },
    {
      status: 429,
      code: "too_many_pending_files",
      when: "The caller has too many started, unfinished files on this job or business. Finish them first (B202)",
    },
    storageDown,
  ],
});

export const finishAttachmentUpload = defineRoute({
  id: "finishAttachmentUpload",
  method: "post",
  path: "/v1/attachments/{attachmentId}/finish",
  tag: "files",
  summary:
    "Mark an uploaded file finished, with the size and type Storage saved. Finished again answers the same",
  access: "job.update_status",
  params: z.object({ attachmentId: z.uuid() }),
  body: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ attachment: attachmentSchema }) },
  errors: [notFound, { status: 409, code: "file_missing", when: "Storage has no file for it yet" }],
});

export const getAttachmentLink = defineRoute({
  id: "getAttachmentLink",
  method: "get",
  path: "/v1/attachments/{attachmentId}/link",
  tag: "files",
  summary: "A short-lived signed link to read a finished file of a job you may see",
  access: "signed_in",
  params: z.object({ attachmentId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({ url: z.url(), expiresAt: z.iso.datetime() }),
  },
  errors: [notFound, storageDown],
});

export const listJobAttachments = defineRoute({
  id: "listJobAttachments",
  method: "get",
  path: "/v1/jobs/{jobId}/attachments",
  tag: "files",
  summary: "Finished files of a job you may see, oldest first, without links",
  access: "signed_in",
  params: z.object({ jobId: z.uuid() }),
  query: pageQuerySchema.extend({ businessId: z.uuid() }),
  response: { status: 200, schema: pageOf(attachmentSchema) },
  errors: [
    { status: 400, code: "validation_failed", when: "A field is wrong, or the cursor is broken" },
    notFound,
  ],
});

// Spec: agent-os/specs/2026-12-21-0631-close-photo-view (B314)
/** The close photo of a done job (B67) with a fresh short read link, for job detail and history. */
export const closePhotoSchema = z.object({
  attachmentId: z.uuid(),
  url: z.url().describe("Signed read link; never saved or logged"),
  expiresAt: z.iso.datetime(),
  takenAt: z.iso.datetime().describe("When the tech added it at close (the file row was made)"),
  takenBy: z.string().nullable().describe("The tech who added it; null when not a member now"),
});
export type ClosePhoto = z.infer<typeof closePhotoSchema>;

export const getJobClosePhoto = defineRoute({
  id: "getJobClosePhoto",
  method: "get",
  path: "/v1/jobs/{jobId}/close-photo",
  tag: "files",
  summary:
    "The job's close photo (its newest finished photo) with a new short-lived read link each call; null when it has none",
  access: "signed_in",
  params: z.object({ jobId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ photo: closePhotoSchema.nullable() }) },
  errors: [notFound, storageDown],
});

export const fileRoutes = [
  startAttachmentUpload,
  finishAttachmentUpload,
  getAttachmentLink,
  listJobAttachments,
  getJobClosePhoto,
] as const;
