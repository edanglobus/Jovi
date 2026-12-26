// Files routes and shapes: attachments on a job. The phone sends the file straight to Storage
// with a signed link; the API only checks rights, keeps the row and mints links.
// Spec: agent-os/specs/2026-12-15-1030-storage-base
import { z } from "zod";
import { jobTechChanged, seenTechId } from "./jobs";
import { definePage, pageTokenSchema } from "./page";
import { defineRoute, pageOf, pageQuerySchema } from "./route";
import { cleanLine } from "./text-inputs";

const MB = 1024 * 1024;
const imageTypes = ["image/jpeg", "image/png", "image/webp", "image/heic"] as const;
const xlsxType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * The private buckets (product spec 8) and their limits. Storage refuses bigger files or
 * other types; the API checks the same numbers first. The migration holds the same values.
 */
export const storageBuckets = {
  "job-media": { maxBytes: 5 * MB, mimeTypes: imageTypes },
  receipts: { maxBytes: 10 * MB, mimeTypes: [...imageTypes, "application/pdf"] },
  exports: { maxBytes: 50 * MB, mimeTypes: [xlsxType, "text/csv", "application/pdf"] },
  imports: { maxBytes: 10 * MB, mimeTypes: [xlsxType, "text/csv"] },
  logos: { maxBytes: 2 * MB, mimeTypes: ["image/png", "image/jpeg"] },
  invoices: { maxBytes: 1 * MB, mimeTypes: ["application/pdf"] },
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
    techId: seenTechId,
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
      when: "The id is already used for another job, kind or person, or the file is finished, or its file is already in Storage: finish it",
    },
    jobTechChanged,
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

// Business logo (B148, issue #171): one logo per business, PNG or JPG up to 2 MB, in the
// private `logos` bucket at `<business_id>/<logo_id>`. The browser checks the file first and
// the API checks it again; Storage refuses the rest. Shown on receipts and customer emails.
// Spec: agent-os/specs/2026-12-21-0730-business-logo

/** The logo file rule: the `logos` bucket's limits (the migration holds the same values). */
export const businessLogoFile = storageBuckets.logos;

const logoTypes = businessLogoFile.mimeTypes;

/** The business's current logo with a fresh short read link (ATTACHMENT_LINK_SECONDS). */
export const businessLogoSchema = z.object({
  id: z.uuid(),
  fileName: z.string().describe("As the owner picked it, shown in Business details only"),
  mimeType: z.enum(logoTypes),
  sizeBytes: z.int().describe("As Storage saved it"),
  addedAt: z.iso.datetime(),
  url: z.url().describe("Signed read link; never saved or logged"),
  expiresAt: z.iso.datetime(),
});
export type BusinessLogo = z.infer<typeof businessLogoSchema>;

const logoParams = z.object({ businessId: z.uuid() });
const logoNotFound = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business, or it was removed",
} as const;

export const getBusinessLogo = defineRoute({
  id: "getBusinessLogo",
  method: "get",
  path: "/v1/businesses/{businessId}/logo",
  tag: "files",
  summary: "The business's current logo with a new short-lived read link; null when it has none",
  access: "business.manage",
  revalidate: "no-store",
  params: logoParams,
  response: { status: 200, schema: z.object({ logo: businessLogoSchema.nullable() }) },
  errors: [logoNotFound, storageDown],
});

export const startBusinessLogo = defineRoute({
  id: "startBusinessLogo",
  method: "post",
  path: "/v1/businesses/{businessId}/logo",
  tag: "files",
  summary:
    "Start a new logo: saves a pending row and answers a signed Storage link the browser PUTs the file to. The old logo stays until finish. The same id again answers a fresh link",
  access: "business.manage",
  params: logoParams,
  body: z.object({
    id: z.uuid().describe("Made in the browser, so a retry reuses it"),
    fileName: cleanLine(z.string().trim().min(1).max(200)),
    mimeType: z.enum(logoTypes).describe("PNG or JPG only"),
    sizeBytes: z.int().min(1).max(businessLogoFile.maxBytes).describe("2 MB at most"),
  }),
  response: {
    status: 201,
    schema: z.object({ logoId: z.uuid(), upload: uploadLinkSchema }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "Not PNG or JPG, over 2 MB, or a field is wrong",
    },
    logoNotFound,
    {
      status: 409,
      code: "logo_id_taken",
      when: "The id is already used by another business or person, or that logo is finished",
    },
    {
      status: 429,
      code: "rate_limited",
      when: "Too many logos started by this caller in a short time. Retry-After gives the seconds to wait",
    },
    storageDown,
  ],
});

export const finishBusinessLogo = defineRoute({
  id: "finishBusinessLogo",
  method: "post",
  path: "/v1/businesses/{businessId}/logo/{logoId}/finish",
  tag: "files",
  summary:
    "Make an uploaded logo the business's logo, with the size and type Storage saved; the old one stops showing. Finished again answers the same",
  access: "business.manage",
  params: z.object({ businessId: z.uuid(), logoId: z.uuid() }),
  response: { status: 200, schema: z.object({ logo: businessLogoSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, no such logo of theirs, or it was removed",
    },
    { status: 409, code: "file_missing", when: "Storage has no file for it yet" },
    storageDown,
  ],
});

export const removeBusinessLogo = defineRoute({
  id: "removeBusinessLogo",
  method: "delete",
  path: "/v1/businesses/{businessId}/logo",
  tag: "files",
  summary:
    "Remove the business's logo: receipts and emails show the initials again. No logo: also 204",
  access: "business.manage",
  params: logoParams,
  response: { status: 204 },
  errors: [logoNotFound],
});

// Page route, not JSON (contract/page.ts): the logo's stable link in customer emails and on the
// receipt page. Answers a redirect to a short signed read link, so the bucket stays private.
export const showBusinessLogo = definePage({
  id: "showBusinessLogo",
  method: "get",
  path: "/logo/{token}",
  tag: "files",
  summary:
    "The logo link in customer emails and the receipt page: a 302 to a new short-lived read link of the business's current logo; 404 when it was replaced or removed",
  params: z.object({ token: pageTokenSchema }),
});

export const filePages = [showBusinessLogo] as const;

export const fileRoutes = [
  startAttachmentUpload,
  finishAttachmentUpload,
  getAttachmentLink,
  listJobAttachments,
  getJobClosePhoto,
  getBusinessLogo,
  startBusinessLogo,
  finishBusinessLogo,
  removeBusinessLogo,
] as const;
