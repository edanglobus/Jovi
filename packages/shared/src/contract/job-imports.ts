// Import past jobs from Excel or CSV. The file goes with every call and is never stored: the API
// reads it and decides, the page only shows. Spec: agent-os/specs/2026-12-27-0930-import-past-jobs
import { z } from "zod";
import { defineRoute, type RouteError } from "./route";

export const MAX_IMPORT_ROWS = 5_000;
export const MAX_IMPORT_FILE_BYTES = 3 * 1024 * 1024;
/** base64 of the biggest file, and room for the choices. Only the two routes that take a file. */
export const MAX_IMPORT_BODY_BYTES = 4.5 * 1024 * 1024;
export const IMPORT_PATH = "/v1/job-imports";

/** What a column of the file can be. In the order the page lists them; `skip` is not imported. */
export const importKinds = [
  "date",
  "amount",
  "customer",
  "phone",
  "address",
  "job_type",
  "tech",
  "quoted",
  "parts",
  "tech_pay",
  "kept",
  "notes",
  "skip",
] as const;
export type ImportKind = (typeof importKinds)[number];

export const importDateOrders = ["month_first", "day_first"] as const;
export type ImportDateOrder = (typeof importDateOrders)[number];

const day = z.iso.date();
const month = z.string().regex(/^\d{4}-\d{2}$/);
const sheetName = z.string().max(200);
const nameInFile = z.string().max(300).describe('As the file has it; "" for rows with none');
const businessId = z.uuid();

const importFileInput = z.object({
  name: z.string().min(1).max(200),
  base64: z
    .base64()
    .min(1)
    .max(Math.ceil(MAX_IMPORT_FILE_BYTES / 3) * 4),
});

export const importChoicesSchema = z.object({
  sheets: z.array(sheetName).min(1).max(100).optional().describe("Left out: we pick"),
  columns: z
    .array(z.object({ index: z.int().min(0).max(199), kind: z.enum(importKinds) }))
    .max(200)
    .optional()
    .describe("Every column that goes somewhere; notes can be more than one. Left out: we pick"),
  dateOrder: z.enum(importDateOrders).optional().describe("The answer to dateQuestion"),
  dateFromAbove: z
    .boolean()
    .optional()
    .describe("true: a row with no date has the date of the row above it"),
  techs: z
    .array(z.object({ name: nameInFile, techId: z.uuid().nullable() }))
    .max(1000)
    .optional()
    .describe("techId null: keep the name of the file"),
  jobTypes: z
    .array(z.object({ name: nameInFile, jobTypeId: z.uuid().nullable() }))
    .max(1000)
    .optional()
    .describe("jobTypeId null: add a job type of this name"),
});
export type ImportChoices = z.infer<typeof importChoicesSchema>;

/** What we say about a column. `error` stops the import, `warning` is for the person to look at. */
export const importFindingCodes = [
  "not_dates",
  "not_prices",
  "not_phones",
  "not_names",
  "too_many_kinds",
  "rows_missing",
  "rows_wrong",
  "looks_like",
  "cannot_check",
  "rows_do_not_add_up",
  "dates",
  "prices",
  "phones",
  "all_filled",
  "rows_filled",
  "kinds",
  "adds_up",
  "not_imported",
] as const;
export type ImportFindingCode = (typeof importFindingCodes)[number];

export const importFindingSchema = z.object({
  level: z.enum(["ok", "warning", "error", "none"]),
  code: z.enum(importFindingCodes),
  count: z.int().nullable(),
  kind: z.enum(importKinds).nullable().describe("For looks_like"),
});
export type ImportFinding = z.infer<typeof importFindingSchema>;

export const importColumnSchema = z.object({
  index: z.int(),
  header: z.string().describe('"" when the file has no header here'),
  samples: z.array(z.string()).max(3),
  kind: z.enum(importKinds),
  finding: importFindingSchema,
});
export type ImportColumn = z.infer<typeof importColumnSchema>;

export const importProblemCodes = [
  "missing_column",
  "missing_about",
  "same_kind_twice",
  "wrong_column",
  "date_order",
  "no_jobs",
] as const;
export const importProblemSchema = z.object({
  code: z.enum(importProblemCodes),
  kind: z.enum(importKinds).nullable(),
});
export type ImportProblem = z.infer<typeof importProblemSchema>;

/** Why a row stays out. */
export const importFixReasons = [
  "no_date",
  "bad_date",
  "future_date",
  "no_amount",
  "bad_amount",
  "nothing_about_it",
  "bad_phone",
  "does_not_add_up",
  "too_long",
] as const;
export const importStayOutReasons = [
  "total",
  "not_a_job",
  "canceled",
  "same_as_row",
  "already_saved",
] as const;
export const importRowReasons = [...importFixReasons, ...importStayOutReasons] as const;
export type ImportRowReason = (typeof importRowReasons)[number];

export const importLeftOutSchema = z.object({
  sheet: z.string(),
  row: z.int().describe("The row number the person sees in Excel"),
  reason: z.enum(importRowReasons),
  text: z.string().nullable().describe("The cell that is wrong, or the sum that doesn't add up"),
  sameAsRow: z.int().nullable(),
  needsFix: z.boolean().describe("false: it stays out for good, like a total or a repeat"),
  customer: z.string().nullable(),
  about: z.string().nullable().describe("Job type and address, as the file has them"),
  cells: z.array(z.string()).describe("The whole row as text, for the download"),
});
export type ImportLeftOut = z.infer<typeof importLeftOutSchema>;

export const importCheckSchema = z.object({
  jobs: z.int(),
  chargedCents: z.int(),
  keptCents: z.int().nullable().describe("null when the file has it for no job"),
  keptUnknownJobs: z.int().describe("Jobs with neither the tech's pay nor what was kept"),
  firstDay: day,
  lastDay: day,
  customers: z.int().describe("Different phone numbers"),
  knownCustomers: z.int().describe("Of these, already in Customers: they stay as they are"),
  jobsWithoutPhone: z.int().describe("The name stays on the job only"),
  maybeTwice: z
    .array(
      z.object({
        row: z.int(),
        day,
        customer: z.string().nullable(),
        amountCents: z.int(),
        savedAmountCents: z.int(),
      }),
    )
    .describe("The same customer on the same day is in Servlex with another price"),
  newJobTypes: z.array(z.string()),
  months: z.array(z.object({ month, jobs: z.int(), chargedCents: z.int() })),
  firstJobs: z
    .array(
      z.object({
        day,
        customer: z.string().nullable(),
        jobType: z.string(),
        address: z.string().nullable(),
        tech: z.string().nullable(),
        amountCents: z.int(),
      }),
    )
    .max(3),
});
export type ImportCheck = z.infer<typeof importCheckSchema>;

export const importPictureSchema = z.object({
  fileName: z.string(),
  rows: z
    .int()
    .describe("Rows under the headers, of the picked sheets: each is a job or in leftOut"),
  sheets: z.array(
    z.object({
      name: z.string(),
      rows: z.int(),
      hidden: z.boolean().describe("Hidden in Excel: read only when the person picks it"),
      sameColumns: z.boolean(),
      picked: z.boolean(),
    }),
  ),
  columns: z.array(importColumnSchema),
  dateOrder: z.enum(importDateOrders).nullable().describe("null when no date needs it"),
  dateQuestion: z
    .object({ text: z.string(), monthFirst: day, dayFirst: day })
    .nullable()
    .describe("Every date of the file can be read two ways: the person says which"),
  rowsWithDateAbove: z
    .int()
    .describe("Rows with no date under a row that has one: the date may be written once a day"),
  problem: importProblemSchema.nullable().describe("What stops the import; null: it can go on"),
  techs: z.array(z.object({ name: nameInFile, jobs: z.int(), techId: z.uuid().nullable() })),
  jobTypes: z.array(
    z.object({
      name: nameInFile,
      jobs: z.int(),
      jobTypeId: z.uuid().nullable(),
      newName: z.string().describe("The name it gets when it is added"),
    }),
  ),
  team: z.array(z.object({ id: z.uuid(), name: z.string() })),
  businessJobTypes: z.array(z.object({ id: z.uuid(), name: z.string() })),
  check: importCheckSchema.nullable().describe("null while there is a problem"),
  leftOut: z.array(importLeftOutSchema),
});
export type ImportPicture = z.infer<typeof importPictureSchema>;

export const jobImportSchema = z.object({
  id: z.uuid(),
  fileName: z.string(),
  jobs: z.int(),
  chargedCents: z.int(),
  newCustomers: z.int(),
  leftOutRows: z.int(),
  firstDay: day,
  lastDay: day,
  createdAt: z.iso.datetime(),
  createdByName: z.string().nullable(),
});
export type JobImport = z.infer<typeof jobImportSchema>;

/** Why a file can't be read, in `details[0].message` of `import_unreadable`. */
export const importFileProblems = [
  "not_supported",
  "password",
  "broken",
  "empty",
  "too_many_rows",
  "too_big",
] as const;
export type ImportFileProblem = (typeof importFileProblems)[number];

const unreadable: RouteError = {
  status: 422,
  code: "import_unreadable",
  when: `The file can't be read; details[0].message says why: ${importFileProblems.join(", ")}`,
};
const tooMany: RouteError = {
  status: 429,
  code: "too_many_requests",
  when: "Too many files were read in the last hour",
};
const importParams = z.object({ importId: z.uuid() });

export const checkJobImport = defineRoute({
  id: "checkJobImport",
  method: "post",
  path: "/v1/job-imports/check",
  tag: "jobs",
  summary:
    "Reads a file of past jobs and answers what would come in: columns, names, totals and the rows that stay out. Writes nothing and keeps no file",
  access: "import.run",
  body: z.object({ businessId, file: importFileInput, choices: importChoicesSchema.default({}) }),
  response: { status: 200, schema: z.object({ picture: importPictureSchema }) },
  errors: [unreadable, tooMany],
});

export const importJobs = defineRoute({
  id: "importJobs",
  method: "post",
  path: IMPORT_PATH,
  tag: "jobs",
  summary:
    "Saves the past jobs of a file, each done on its own day with the file's amounts. No ledger line, no email, no notification. The same id again answers the saved import",
  access: "import.run",
  body: z.object({
    id: z.uuid().describe("Made by the page, so a retry never imports twice"),
    businessId,
    file: importFileInput,
    choices: importChoicesSchema.default({}),
    seen: z
      .object({ jobs: z.int().min(1), chargedCents: z.int().min(0) })
      .describe("The totals the person said yes to"),
  }),
  response: { status: 200, schema: z.object({ import: jobImportSchema }) },
  errors: [
    unreadable,
    tooMany,
    {
      status: 409,
      code: "import_not_ready",
      when: "A column is wrong or missing, or a question about the file is open",
    },
    {
      status: 409,
      code: "import_changed",
      when: "What would be saved is not what the person saw, or another import came in. Check again",
    },
    { status: 409, code: "import_id_taken", when: "This id is another import's" },
  ],
});

export const listJobImports = defineRoute({
  id: "listJobImports",
  method: "get",
  path: IMPORT_PATH,
  tag: "jobs",
  summary: "The business's imports that were not undone, newest first, at most 50",
  access: "import.run",
  query: z.object({ businessId }),
  response: { status: 200, schema: z.object({ imports: z.array(jobImportSchema).max(50) }) },
});

export const undoJobImport = defineRoute({
  id: "undoJobImport",
  method: "post",
  path: "/v1/job-imports/{importId}/undo",
  tag: "jobs",
  summary:
    "Takes an import back: its jobs, and the customers it added that nobody changed and that have no other job. Again answers the same",
  access: "import.run",
  params: importParams,
  body: z.object({ businessId }),
  response: {
    status: 200,
    schema: z.object({ jobs: z.int(), customers: z.int().describe("Customers taken back") }),
  },
  errors: [{ status: 404, code: "not_found", when: "No such import in this business" }],
});

/** The routes that take a file, so a bigger body (MAX_IMPORT_BODY_BYTES). */
export const IMPORT_FILE_PATHS = [checkJobImport.path, importJobs.path] as const;

export const jobImportRoutes = [checkJobImport, importJobs, listJobImports, undoJobImport] as const;
