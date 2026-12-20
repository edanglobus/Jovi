// A saved export as the API answers it (B173): the state is worked out when read, so a parked
// queue item shows failed and an old file shows expired with no job to update rows.
// Spec: agent-os/specs/2026-12-20-1910-large-export-queue
import {
  EXPORT_GIVE_UP_MINUTES,
  EXPORT_KEEP_DAYS,
  type SavedExport,
  XLSX_MIME_TYPE,
} from "@jovi/shared";
import type { ExportFileTarget, SavedExportRow } from "./ports";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** The private bucket saved exports live in (product spec 8). */
export const EXPORTS_BUCKET = "exports";
export const EXPORT_MIME_TYPE = XLSX_MIME_TYPE;

/** Where the handler saves the file; the same path analytics.finish_export keeps. */
export const exportTarget = (businessId: string, exportId: string): ExportFileTarget => ({
  bucket: EXPORTS_BUCKET,
  path: `${businessId}/${exportId}.xlsx`,
});

const iso = (time: string) => new Date(time).toISOString();

export function savedExport(row: SavedExportRow, now = Date.now()): SavedExport {
  const createdAt = iso(row.createdAt);
  const readyAt = row.readyAt === null ? null : iso(row.readyAt);
  const expiresAt =
    readyAt === null
      ? null
      : new Date(Date.parse(readyAt) + EXPORT_KEEP_DAYS * DAY_MS).toISOString();
  let state: SavedExport["state"] = row.state;
  if (row.state === "ready" && expiresAt !== null && Date.parse(expiresAt) <= now) {
    state = "expired";
  }
  if (
    row.state === "building" &&
    Date.parse(createdAt) + EXPORT_GIVE_UP_MINUTES * MINUTE_MS <= now
  ) {
    state = "failed";
  }
  return {
    id: row.id,
    businessId: row.businessId,
    state,
    jobs: row.jobs,
    createdAt,
    readyAt,
    expiresAt,
  };
}
