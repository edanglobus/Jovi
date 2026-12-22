// Postgres side of StaleFiles: files.stale_files and files.mark_files_removed (migration
// 20261220174200, B174), files.mark_logos_removed (B318), invoice PDFs since B410. No caller: the queue handler runs
// them as the system.
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { StaleFiles } from "../../application/ports";

const staleRow = z.object({
  bucket: z.string(),
  path: z.string(),
  attachment_id: z.uuid().nullable(),
  logo_id: z.uuid().nullable(),
  invoice_id: z.uuid().nullable(),
});

export function createStaleFilesRepo(db: Db): StaleFiles {
  return {
    list: (businessId, max) =>
      db.asSystem(async (query) => {
        const rows = await query(
          "select bucket, path, attachment_id, logo_id, invoice_id from files.stale_files($1, $2)",
          [businessId, max],
        );
        return z
          .array(staleRow)
          .parse(rows)
          .map((row) => ({
            bucket: row.bucket,
            path: row.path,
            attachmentId: row.attachment_id,
            logoId: row.logo_id,
            invoiceId: row.invoice_id,
          }));
      }),
    markRemoved: (businessId, ids) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ marked: number }>(
          "select files.mark_files_removed($1, $2::uuid[]) as marked",
          [businessId, ids],
        );
        return row?.marked ?? 0;
      }),
    markLogosRemoved: (businessId, ids) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ marked: number }>(
          "select files.mark_logos_removed($1, $2::uuid[]) as marked",
          [businessId, ids],
        );
        return row?.marked ?? 0;
      }),
  };
}
