// One of the caller's saved exports and, when ready, a short read link signed with their own
// token (B173; Storage RLS asks analytics.may_read_export).
// Spec: agent-os/specs/2026-12-20-1910-large-export-queue
import { EXPORT_LINK_SECONDS, type ExportWithLink, err, ok, type Result } from "@jovi/shared";
import type { ExportLinkSigner, ExportSignFailure, SavedExportsRepo } from "./ports";
import { EXPORTS_BUCKET, savedExport } from "./saved-export";

/** Storage did not sign: the route logs `storage` and picks the code. */
export interface ExportStorageFailed {
  ok: false;
  error: "storage_refused" | "storage_unavailable";
  storage: ExportSignFailure;
}

export const getExport =
  (deps: { exports: SavedExportsRepo; signer: ExportLinkSigner }) =>
  async (
    userId: string,
    accessToken: string,
    businessId: string,
    exportId: string,
  ): Promise<Result<ExportWithLink, "not_found"> | ExportStorageFailed> => {
    const row = await deps.exports.read(userId, businessId, exportId);
    if (row === null) return err("not_found");
    const saved = savedExport(row);
    if (saved.state !== "ready" || row.storagePath === null)
      return ok({ export: saved, link: null });
    const signed = await deps.signer.read(
      { bucket: EXPORTS_BUCKET, path: row.storagePath },
      accessToken,
      EXPORT_LINK_SECONDS,
    );
    if (signed.ok) return ok({ export: saved, link: signed.link });
    return {
      ok: false,
      error: signed.failure.reason === "refused" ? "storage_refused" : "storage_unavailable",
      storage: signed.failure,
    };
  };
