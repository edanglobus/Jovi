// The Excel file of the job list, made at once or queued. Its own file: the bell reads a ready one on every web page, and
// one name from a contract file brings the whole file into the first load.
// Spec: agent-os/specs/2026-12-15-0200-history-export
import { z } from "zod";
import { checkJobFilters, jobFiltersSchema } from "./jobs";
import { defineRoute } from "./route";

/** Most jobs a queued or compare export holds; more must be narrowed with filters. */
export const EXPORT_MAX_JOBS = 10_000;

/** MIME type of the Excel file the export answers. */
export const XLSX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// POST, not GET: the filters can hold a phone or a name, which must stay out of URLs and logs.
export const exportJobs = defineRoute({
  id: "exportJobs",
  method: "post",
  path: "/v1/exports/jobs",
  tag: "analytics",
  summary:
    "An Excel file of exactly the jobs the same filters list in searchJobs, with their totals: every job if you see all jobs in a business, else your own",
  access: "signed_in",
  noBusinessCheck:
    "Reads through searchJobs: a businessId filter is checked, and the database scopes each business by the caller's live actions",
  body: checkJobFilters(jobFiltersSchema),
  response: {
    status: 200,
    schema: z.object({
      /** The .xlsx file, base64. Sheets: Jobs, Summary (per business and per tech). */
      fileBase64: z.base64(),
      mimeType: z.literal(XLSX_MIME_TYPE),
      /** Jobs in the file, the same number searchJobs counts for these filters. */
      jobs: z.int().min(0),
      /** Same lines as searchJobs totals: one per business, money never added across businesses. */
      totals: z.array(
        z.object({ businessId: z.uuid(), jobs: z.int().min(0), amountCents: z.int() }),
      ),
    }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "A filter is wrong, minAmountCents is above maxAmountCents, or from is not before to",
    },
    {
      status: 403,
      code: "permission_denied",
      when: "The caller was turned off in the businessId business after the token was issued, or sees every job of a business in the file but lacks export.run there (checked live)",
    },
    { status: 404, code: "not_found", when: "The caller is not in the businessId business" },
    {
      status: 422,
      code: "export_too_large",
      when: "More than EXPORT_INSTANT_MAX_JOBS jobs match; queue it (queueJobsExport) or narrow the filters",
    },
  ],
});

export type JobsExport = z.infer<typeof exportJobs.response.schema>;

// Large job-list exports on the queue (B173): built in the background, saved to the `exports`
// bucket, the requester gets an export_ready notification and reads a short link.
// Spec: agent-os/specs/2026-12-20-1910-large-export-queue

/** Most jobs exportJobs builds in one request; above it the screens queue the export (B304). */
export const EXPORT_INSTANT_MAX_JOBS = 2_000;

/** Exports one person may have building in one business at once. */
export const EXPORT_MAX_BUILDING = 3;

/** Days a saved export can be read (product spec 8: the `exports` bucket keeps 7 days). */
export const EXPORT_KEEP_DAYS = 7;

/** A saved export still building this long after it was queued counts as failed. */
export const EXPORT_GIVE_UP_MINUTES = 60;

/** Seconds a saved export's read link works. */
export const EXPORT_LINK_SECONDS = 300;

export const savedExportStates = ["building", "ready", "failed", "expired"] as const;

export const savedExportSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  state: z.enum(savedExportStates),
  /** Jobs counted when it was queued. */
  jobs: z.int().min(0),
  createdAt: z.iso.datetime(),
  readyAt: z.iso.datetime().nullable(),
  /** readyAt + EXPORT_KEEP_DAYS; null until ready. */
  expiresAt: z.iso.datetime().nullable(),
});
export type SavedExport = z.infer<typeof savedExportSchema>;

const queueJobsExportBody = checkJobFilters(
  jobFiltersSchema.extend({
    id: z.uuid().describe("Made on the device, so a retry reuses it"),
    businessId: z.uuid().describe("A queued export is for one business"),
  }),
);
export type QueueJobsExportBody = z.infer<typeof queueJobsExportBody>;

// POST, not GET: the filters can hold a phone or a name, which must stay out of URLs and logs.
export const queueJobsExport = defineRoute({
  id: "queueJobsExport",
  method: "post",
  path: "/v1/exports/jobs/queue",
  tag: "analytics",
  summary:
    "Queue an Excel file of the jobs these filters list in one business; you get an export_ready notification when it is saved. For lists above EXPORT_INSTANT_MAX_JOBS. The same id again answers the same",
  access: "export.run",
  body: queueJobsExportBody,
  response: { status: 202, schema: z.object({ export: savedExportSchema }) },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "A filter is wrong, businessId is missing, minAmountCents is above maxAmountCents, or from is not before to",
    },
    { status: 403, code: "permission_denied", when: "The caller lacks export.run (checked live)" },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
    {
      status: 409,
      code: "export_id_taken",
      when: "The id is already used for another body, business or person",
    },
    {
      status: 422,
      code: "export_too_large",
      when: "More than EXPORT_MAX_JOBS jobs match; narrow the filters",
    },
    {
      status: 429,
      code: "too_many_exports",
      when: "The caller already has EXPORT_MAX_BUILDING exports building in the business",
    },
  ],
});

export const getExport = defineRoute({
  id: "getExport",
  method: "get",
  path: "/v1/exports/{exportId}",
  tag: "analytics",
  summary:
    "One of your saved exports and, when it is ready and not expired, a short-lived link to read the file",
  access: "export.run",
  params: z.object({ exportId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({
      export: savedExportSchema,
      /** Only when state is ready; works EXPORT_LINK_SECONDS. */
      link: z.object({ url: z.url(), expiresAt: z.iso.datetime() }).nullable(),
    }),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "exportId or businessId is wrong" },
    { status: 403, code: "permission_denied", when: "The caller lacks export.run (checked live)" },
    {
      status: 404,
      code: "not_found",
      when: "No such export of yours in the business (only the person who queued it reads it), or Storage refused the link",
    },
    {
      status: 503,
      code: "storage_unavailable",
      when: "Storage could not be reached, or is not set up here (staging, prod). Nothing was signed; retry",
    },
  ],
});

export type ExportWithLink = z.infer<typeof getExport.response.schema>;
