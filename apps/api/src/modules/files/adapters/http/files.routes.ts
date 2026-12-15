// HTTP side of files (spec 2026-12-15-1030-storage-base). The phone sends file bytes straight
// to Storage; these routes only check rights, keep the row and sign links.
import {
  finishAttachmentUpload,
  getAttachmentLink,
  listJobAttachments,
  startAttachmentUpload,
} from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, conflict, notFound, validationFailed } from "../../../../platform/errors";
import type { Caller } from "../../../../platform/http";
import { type AppEnv, assertCan, assertMember, mountRoute } from "../../../../platform/http";
import type { finishUpload } from "../../application/finish-upload";
import type { listJobFiles } from "../../application/list-job-files";
import type { readLink } from "../../application/read-link";
import type { startUpload } from "../../application/start-upload";

export interface FileRouteDeps {
  startUpload: ReturnType<typeof startUpload>;
  finishUpload: ReturnType<typeof finishUpload>;
  readLink: ReturnType<typeof readLink>;
  listJobFiles: ReturnType<typeof listJobFiles>;
}

const noFile = () => notFound("not_found", "Not found");
const storageDown = () =>
  new AppError({
    kind: "unavailable",
    code: "storage_unavailable",
    message: "Storage could not be reached; try again",
  });

/** The auth middleware always sets it; without it no link can be signed as the caller. */
function tokenOf(caller: Caller): string {
  if (!caller.accessToken) {
    throw new AppError({ kind: "internal", code: "internal_error", message: "No access token" });
  }
  return caller.accessToken;
}

export function mountFileRoutes(app: Hono<AppEnv>, deps: FileRouteDeps) {
  mountRoute(app, startAttachmentUpload, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "job.update_status");
    const result = await deps.startUpload(caller.userId, tokenOf(caller), body);
    if (result.ok) return result.value;
    switch (result.error) {
      case "bad_type":
        throw validationFailed([
          { path: "mimeType", message: "This file type is not allowed for this kind" },
        ]);
      case "too_big":
        throw validationFailed([{ path: "sizeBytes", message: "This file is too big" }]);
      case "taken":
        throw conflict("attachment_id_taken", "This file id is already used");
      case "not_found":
        throw noFile();
      case "storage_unavailable":
        throw storageDown();
    }
  });
  mountRoute(app, finishAttachmentUpload, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.update_status");
    const result = await deps.finishUpload(caller.userId, body.businessId, params.attachmentId);
    if (result.ok) return { attachment: result.value };
    if (result.error === "missing") throw conflict("file_missing", "Upload the file first");
    throw noFile();
  });
  // signed_in: "see jobs" is all or own only (8.6), which no single key holds; the database
  // checks it live (http-contract.md, third exception).
  mountRoute(app, getAttachmentLink, async ({ caller, params, query }) => {
    assertMember(caller, query.businessId);
    const result = await deps.readLink(
      caller.userId,
      tokenOf(caller),
      query.businessId,
      params.attachmentId,
    );
    if (result.ok) return result.value;
    if (result.error === "storage_unavailable") throw storageDown();
    throw noFile();
  });
  mountRoute(app, listJobAttachments, async ({ caller, params, query }) => {
    assertMember(caller, query.businessId);
    const result = await deps.listJobFiles(caller.userId, { ...query, jobId: params.jobId });
    if (result.ok) return result.value;
    if (result.error === "bad_cursor")
      throw validationFailed([{ path: "cursor", message: "This cursor is not from this list" }]);
    throw noFile();
  });
}
